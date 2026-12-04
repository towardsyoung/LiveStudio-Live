"use strict";

// One media-element source feeds both the Chrome output and the recorder.
const studioSound = (() => {
  let context, mix, videoGain, voiceGain;
  function resume() {
    context ??= new AudioContext();
    return context.resume();
  }
  function mixer() {
    if (!mix) {
      const source = context.createMediaElementSource(video);
      mix = context.createGain();
      videoGain = context.createGain();
      voiceGain = context.createGain();
      monitorGain = context.createGain();
      monitorGain.gain.value = monitorMuted ? 0 : 1;
      source.connect(videoGain);
      videoGain.connect(monitorGain).connect(context.destination);
      videoGain.connect(mix);
      voiceGain.connect(context.destination);
      voiceGain.connect(mix);
      video.muted = false;
    }
    return { context, mix, videoGain, voiceGain };
  }
  return { resume, mixer };
})();

// Composite the room at a fixed resolution while the operator uses the workbench.
(() => {
  const width = 720, height = 1280;
  const button = $('record'), download = $('record-download');
  const room = $('room');
  const localImages = new Map(), decodedImages = new Map();
  const overlayNodes = ['.room-top', '.room-tags', '.room-campaign', '.chat-area', '.room-bottom', '#rank-sheet', '#room-menu'].map(s => room.querySelector(s));
  let filesReady = location.protocol !== 'file:';
  let session;

  function note(text) {
    $('record-result').hidden = false;
    $('record-note').textContent = text;
  }

  // file:// media plays normally but can taint a recording canvas. Use local,
  // bundled copies as same-document blobs only when recording from a file URL.
  async function prepareMedia() {
    if (filesReady) return;
    const script = document.createElement('script');
    script.src = 'assets/record-media.js';
    try {
      await new Promise((resolve,reject)=>{
        script.onload=resolve;
        script.onerror=()=>reject(Error('录制素材缺失，请重新解压完整项目包。'));
        document.head.append(script);
      });
      const media = window.liveStudioRecordingAssets;
      if (!media || !names.every(n=>media[n+'.mp4'])) throw Error('录制素材包不完整。');
      const urls = new Map();
      try {
        for (const [path,data] of Object.entries(media)) {
          const mime = path.endsWith('.mp4') ? 'video/mp4' : path.endsWith('.png') ? 'image/png' : 'image/jpeg';
          const parts = [];
          for (let i=0;i<data.length;i+=262144) {
            const bytes=atob(data.slice(i,i+262144));
            const part=new Uint8Array(bytes.length);
            for(let j=0;j<part.length;j++)part[j]=bytes.charCodeAt(j);
            parts.push(part);
          }
          urls.set(path,URL.createObjectURL(new Blob(parts,{type:mime})));
        }
      } catch (error) {
        urls.forEach(url=>URL.revokeObjectURL(url));throw error;
      }
      for (const name of names) clips.get(name).url=urls.get(name+'.mp4');
      for (const [path,url] of urls) if(path.startsWith('assets/'))localImages.set(path,url);
    } finally {
      delete window.liveStudioRecordingAssets;
      script.remove();
    }
    filesReady = true;
    if (names.includes(active)) {
      const position = video.currentTime;
      video.src = clips.get(active).url;
      if (position > 0) video.currentTime = position;
      if (!paused) startPlayback();
    }
  }

  function imageFor(element) {
    if (!localImages.size && location.protocol !== 'file:') return element;
    const path = element.getAttribute('src');
    if (!localImages.has(path)) return null;
    if (!decodedImages.has(path)) {
      const img = new Image();
      img.src = localImages.get(path);
      decodedImages.set(path, img);
    }
    return decodedImages.get(path);
  }

  function cover(ctx, media, x, y, w, h) {
    const mw = media.videoWidth || media.naturalWidth, mh = media.videoHeight || media.naturalHeight;
    if (!mw || !mh || w <= 0 || h <= 0) return;
    const scale = Math.max(w / mw, h / mh);
    ctx.drawImage(media,(mw-w/scale)/2,(mh-h/scale)/2,w/scale,h/scale,x,y,w,h);
  }

  function rounded(ctx, rect, radius) {
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.width, rect.height, Math.max(0,Math.min(radius,rect.width/2,rect.height/2)));
  }

  // Use browser text layout, including the line breaks in long audience comments.
  function paintText(ctx, node, style) {
    const range = document.createRange();
    range.selectNodeContents(node);
    ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ctx.fillStyle = style.color;
    ctx.textBaseline = 'middle';
    const rects = range.getClientRects();
    if (rects.length === 1) {
      const r = rects[0];
      ctx.fillText(node.textContent,r.x,r.y+r.height/2);
    } else if (rects.length) {
      let offset = 0;
      for (const char of node.textContent) {
        range.setStart(node,offset);
        offset += char.length;
        range.setEnd(node,offset);
        const r = range.getBoundingClientRect();
        ctx.fillText(char,r.x,r.y+r.height/2);
      }
    }
  }

  function paintNode(ctx, node) {
    if (node.hidden) return;
    const r = node.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const style = getComputedStyle(node);
    ctx.save();
    ctx.globalAlpha *= Number(style.opacity);
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    rounded(ctx,r,radius);
    ctx.fillStyle = style.backgroundColor;
    if (node.classList.contains('level') || node.id === 'arrival') {
      const colors = node.id === 'arrival' ? ['#ab21b7ba','#67399b91'] :
        node.dataset.tier === '0' ? ['#5890dc','#4865bb'] : ['#ab6ce8','#6274ed'];
      const gradient = ctx.createLinearGradient(r.left,r.top,r.right,r.bottom);
      colors.forEach((color,i)=>gradient.addColorStop(i,color));
      ctx.fillStyle = gradient;
    }
    ctx.fill();
    if (node.tagName === 'IMG') {
      ctx.clip();
      const img = imageFor(node);
      if (img?.complete) cover(ctx,img,r.x,r.y,r.width,r.height);
    } else if (node instanceof SVGSVGElement) {
      ctx.translate(r.x,r.y);
      ctx.scale(r.width/24,r.height/24);
      const path = node.querySelector('path');
      if (path) {
        const shape = new Path2D(path.getAttribute('d'));
        if (style.fill !== 'none') { ctx.fillStyle = style.fill; ctx.fill(shape); }
        ctx.strokeStyle = style.stroke; ctx.lineWidth = parseFloat(style.strokeWidth)||1;
        ctx.lineJoin = 'round'; ctx.lineCap='round';ctx.stroke(shape);
      }
    } else if (node.tagName === 'INPUT') {
      ctx.fillStyle = '#fff';ctx.textBaseline = 'middle';
      ctx.font = style.fontSize+' '+style.fontFamily;
      ctx.fillText(node.value||node.placeholder,r.x+3,r.y+r.height/2,r.width-6);
    } else {
      if (['hidden','auto','scroll'].includes(style.overflowY)) ctx.clip();
      const children = node.id === 'top-faces' ? [...node.childNodes].reverse() : node.childNodes;
      for (const child of children) {
        if (child.nodeType === Node.ELEMENT_NODE) paintNode(ctx,child);
        else if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) paintText(ctx,child,style);
      }
    }
    if (parseFloat(style.borderTopWidth)>0 && node.tagName !== 'INPUT' && !(node instanceof SVGSVGElement)) {
      rounded(ctx,r,radius);ctx.strokeStyle=style.borderTopColor;ctx.lineWidth=parseFloat(style.borderTopWidth);ctx.stroke();
    }
    ctx.restore();
  }

  function makePainter(canvas) {
    const ctx = canvas.getContext('2d', {alpha:false});
    const overlay = document.createElement('canvas');
    overlay.width=width; overlay.height=height;
    const ui = overlay.getContext('2d');
    const background = document.createElement('canvas');
    background.width=width; background.height=height;
    const frame = background.getContext('2d',{alpha:false});
    const shade = ctx.createLinearGradient(0,0,0,height);
    for (const [p,c] of [[0,'#00000012'],[.18,'#0000'],[.7,'#0000'],[1,'#00000020']]) shade.addColorStop(p,c);
    let lastOverlay = -Infinity;
    return time => {
      if (video.readyState >= 2) cover(frame,video,0,0,width,height);
      ctx.drawImage(background,0,0);
      if (!room.classList.contains('is-simulated')) {
        lastOverlay = -Infinity;
        return;
      }
      ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
      const r = room.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (time-lastOverlay >= 125) {
        ui.setTransform(1,0,0,1,0,0);ui.clearRect(0,0,width,height);
        ui.scale(width/r.width,height/r.height);ui.translate(-r.x,-r.y);
        overlayNodes.forEach(node => paintNode(ui,node));
        lastOverlay = time;
      }
      ctx.drawImage(overlay,0,0);
      if ($('rank-sheet').hidden && $('room-menu').hidden) {
        ctx.save();ctx.scale(width/r.width,height/r.height);ctx.translate(-r.x,-r.y);
        for (const heart of $('hearts').children) paintNode(ctx,heart);
        ctx.restore();
      }
    };
  }

  function reset(run) {
    cancelAnimationFrame(run.frame);
    if (run.out) studioSound.mixer().mix.disconnect(run.out);
    run.stream?.getTracks().forEach(t => t.stop());
    run.out?.stream.getTracks().forEach(t => t.stop());
    session = null;
    button.disabled = !playbackOwner;
    button.classList.remove('recording');
    button.lastElementChild.textContent = '开始录制';
  }

  function finish(run) {
    const type = run.recorder.mimeType || run.chunks[0]?.type || '';
    reset(run);
    if (!run.chunks.length) { note('录像未生成，请重新录制。'); return; }
    const blob = new Blob(run.chunks,{type});
    const suffix = type.includes('mp4') ? 'mp4' : 'webm';
    if (download.href) URL.revokeObjectURL(download.href);
    download.href = URL.createObjectURL(blob);
    download.download = '直播演示-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+suffix;
    download.hidden = false;
    note((run.error ? '录制中断，已保留可用片段' : '录制完成')+' · '+suffix.toUpperCase()+' · '+(blob.size/1048576).toFixed(1)+' MB');
    download.click();
  }

  function stop() {
    if (session?.recorder?.state === 'recording') {
      button.disabled=true;
      session.recorder.stop();
    }
  }

  async function start() {
    if (session) return;
    const run = {chunks:[]};
    session = run;
    button.disabled=true;
    try {
      button.lastElementChild.textContent='准备录制…';
      await studioSound.resume();
      await prepareMedia();
      const { context, mix } = studioSound.mixer();
      run.out = context.createMediaStreamDestination();
      mix.connect(run.out);
      if (video.readyState < 2) {
        await new Promise((resolve,reject) => {
          const ready=()=>{clearTimeout(timer);resolve()};
          const timer=setTimeout(()=>{video.removeEventListener('loadeddata',ready);reject(Error('视频尚未就绪，请播放后重试。'))},7000);
          video.addEventListener('loadeddata',ready,{once:true});
        });
      }
      if (!playbackOwner || document.hidden || $('studio').hidden) throw Error('请在工作台页面开始录制。');
      const canvas = document.createElement('canvas');
      canvas.width=width; canvas.height=height;
      const draw = makePainter(canvas);
      draw(performance.now());
      run.stream = canvas.captureStream(30);
      run.stream.addTrack(run.out.stream.getAudioTracks()[0]);
      const formats = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm'];
      for (const mimeType of formats.filter(t=>MediaRecorder.isTypeSupported(t))) {
        try {
          run.recorder = new MediaRecorder(run.stream,{mimeType,videoBitsPerSecond:4500000});
          run.recorder.ondataavailable=e=>{if(e.data.size)run.chunks.push(e.data)};
          run.recorder.onstop=()=>finish(run);
          run.recorder.onerror=()=>{run.error=true;stop()};
          run.recorder.start(1000);
          break;
        } catch { run.recorder=null; }
      }
      if (!run.recorder) throw Error('浏览器缺少可用的视频编码器，请换用 Chrome 或 Safari。');
      button.classList.add('recording');button.disabled=false;
      note('正在录制直播间画面、素材原声和已开启的场控语音');
      const began=performance.now();
      let lastFrame=-Infinity, lastSecond=-1;
      function tick(now) {
        if (session!==run || run.recorder.state!=='recording') return;
        const second = Math.floor((now-began)/1000);
        if (second!==lastSecond) {
          button.lastElementChild.textContent='停止录制 '+String(Math.floor(second/60)).padStart(2,'0')+':'+String(second%60).padStart(2,'0');
          lastSecond=second;
        }
        try { if (now-lastFrame>=30) { draw(now);lastFrame=now; } }
        catch { run.error=true;stop();return; }
        run.frame=requestAnimationFrame(tick);
      }
      tick(began);
    } catch (error) { reset(run);note('无法开始录制：'+error.message); }
  }

  button.onclick=()=>{
    if (session) { stop();return; }
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !window.AudioContext) {
      note('当前浏览器不支持直播间录制，请使用桌面版 Chrome 或 Safari。');return;
    }
    start();
  };
  document.querySelectorAll('[data-tab]').forEach(tab=>tab.addEventListener('click',()=>{
    if(tab.dataset.tab!=='studio')stop();
  }));
  window.addEventListener('studio-owner-released', stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
})();
