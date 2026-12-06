"use strict";
const $ = id => document.getElementById(id);

const paths = {
  screen: 'M3 4h18v13H3z M8 21h8 M12 17v4',
  expand: 'M9 3H3v6 M15 3h6v6 M21 15v6h-6 M3 15v6h6',
  users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a4 4 0 0 1 0 7 M18 15a4 4 0 0 1 3 4',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8z',
  sliders: 'M3 7h7m4 0h7 M3 17h11m4 0h3 M10 4v6 M16 14v6',
  enter: 'M13 4h7v16h-7 M2 12h13 M10 7l5 5-5 5',
  userplus: 'M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M2 21v-2c0-5 13-5 13 0v2 M19 7v8 M15 11h8',
  heart: 'M20.8 4.8c-2.5-2.5-6.4-1.7-8.8 1.2-2.4-2.9-6.3-3.7-8.8-1.2-2.6 2.7-2 6.5.4 9L12 22l8.4-8.2c2.4-2.5 3-6.3.4-9z',
  send: 'm21 3-7 18-4-8-8-4z M10 13 21 3',
  activity: 'M2 12h5l3-8 4 16 3-8h5',
  trash: 'M3 6h18 M8 6V3h8v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  mute: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M22 9l-6 6',
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  play: 'M6 3l15 9-15 9z',
  pause: 'M8 5v14 M16 5v14',
  skip: 'M5 4l10 8-10 8V4z M19 5v14',
  chat: 'M3 4h18v13H9l-6 4z',
  film: 'M3 4h18v16H3z M3 9h18',
  check: 'm4 12 5 5L20 6',
  sun: 'M12 3v2 M12 19v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M3 12h2 M19 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
  share: 'M14 3l9 8-9 8v-5C8 14 4 16 1 21c1-9 5-13 13-13z',
  radio: 'M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0z M8.5 15.5a5 5 0 0 1 0-7 M15.5 8.5a5 5 0 0 1 0 7 M5.7 18.3a9 9 0 0 1 0-12.6 M18.3 5.7a9 9 0 0 1 0 12.6',
  arrowUp: 'M12 19V5 M5 12l7-7 7 7',
  arrowDown: 'M12 5v14 M5 12l7 7 7-7',
  search: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z M21 21l-4.3-4.3'
};

function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>';
}

function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    if (paths[el.dataset.icon]) el.innerHTML = icon(el.dataset.icon);
  });
}
hydrateIcons();

const names = [
  '待机（15 秒）', '待机（4 秒）', '欢迎（3 秒）', '谢谢关注（3 秒）',
  '你猜啊（3 秒）', '看手机（4 秒）', '来了坐会吧（4 秒）', '我 00 后的哦（3 秒）', '辛苦了，歇一会（5 秒）'
];
const builtinMedia = JSON.parse($('demo-catalog').textContent) ??
  names.map(name => ({ name, url: name + '.mp4', poster: 'assets/' + name + '.jpg' }));
const clips = new Map(builtinMedia.map(({ name, url, poster }) => [name, { url, poster }]));
const clipMeta = new Map(builtinMedia.map(({ name }) => [name, { builtin: true, duration: null }]));
const standbys = builtinMedia.filter(clip => clip.name.startsWith('待机')).map(clip => clip.name);
const builtinPreset = name => clips.has(name) ? name : '';

const defaultConfig = {
  idle: standbys.length ? standbys : [...clips.keys()],
  pools: {}, lines: {}, cooldowns:{join:10}, gift: builtinPreset('谢谢关注（3 秒）'), share: '', likeThreshold: 10, gifts: {},
  actions: {}, giftActions: {},
  join: builtinPreset('欢迎（3 秒）'),
  follow: builtinPreset('谢谢关注（3 秒）'),
  like: '',
  comments: [
    { words: '你是不是AI，主播是AI吗，你是AI吗', clip: builtinPreset('你猜啊（3 秒）') },
    { words: '你多大了，几岁了', clip: builtinPreset('我 00 后的哦（3 秒）') },
    { words: '刚下班，好累', clip: builtinPreset('辛苦了，歇一会（5 秒）') }
  ]
};

let config = structuredClone(defaultConfig);
try {
  const saved = JSON.parse(localStorage.getItem('studio.rules.v1'));
  if (saved) config = ruleConfig({ ...defaultConfig, gift:'', ...saved }) || config;
} catch {}

function save() {
  try {
    localStorage.setItem('studio.rules.v1', JSON.stringify(config));
  } catch {
    log('设置仅在本次生效', '浏览器未允许保存设置');
  }
  updateNavCounts();
  syncSimulatorMeta();
}

function el(tag, cls, txt) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (txt !== undefined) node.textContent = txt;
  return node;
}

function toast(message, tone = 'info') {
  const region = $('toast-region');
  if (!region) return;
  const item = el('div', 'toast' + (tone === 'warn' ? ' is-warn' : ''));
  item.append(el('span', 'toast-dot'), el('span', '', message));
  region.append(item);
  while (region.children.length > 3) region.firstChild.remove();
  setTimeout(() => item.remove(), 3000);
}

/* ---------- Theme Toggle (Follows system by default, persists overrides) ---------- */
(function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const btn = $('theme-toggle');
  if (!meta || !btn) return;
  const darkMql = window.matchMedia('(prefers-color-scheme: dark)');

  function currentScheme() {
    if (meta.content === 'dark' || meta.content === 'light') return meta.content;
    return darkMql.matches ? 'dark' : 'light';
  }

  btn.addEventListener('click', () => {
    const target = currentScheme() === 'dark' ? 'light' : 'dark';
    const sys = darkMql.matches ? 'dark' : 'light';
    if (target === sys) {
      try { localStorage.removeItem('studio.theme.v1'); } catch {}
      meta.content = 'light dark';
    } else {
      try { localStorage.setItem('studio.theme.v1', target); } catch {}
      meta.content = target;
    }
  });

  window.addEventListener('storage', e => {
    if (e.key === 'studio.theme.v1') {
      meta.content = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark';
    }
  });
})();

/* ---------- Playback, Queue & Transport ---------- */
const video = $('video');
const firstCover = clips.get(defaultConfig.idle[0])?.poster;
if (firstCover) video.poster = firstCover;
document.querySelector('#room .profile img').src = firstCover || 'assets/fans/wanfeng.jpg';
const queue = [];
const failed = new Set();
let active = '', response = false, paused = false, seq = 0, lastIdle = '', followed = false;
let monitorMuted = true, monitorGain = null;
let outputWindow = null;
let logFilter = 'all';
let playbackOwner = false, activeJob = null, activeJobStarted = false;
const lastLivePlay = new Map();
function cooling(type, now) {
  return now - (lastLivePlay.get(type) || 0) < (config.cooldowns[type] || 0) * 1000;
}
let liveArmedSession = null, lastCanvasFrameAt = null, outputCanvas = null;

function playbackResult(job, result) {
  if (job) window.dispatchEvent(new CustomEvent('studio-playback-result', {
    detail: { job, result, at: new Date().toISOString() }
  }));
}

function removeQueued(predicate, result) {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (predicate(queue[i])) playbackResult(queue.splice(i, 1)[0], result);
  }
}

function armLive(sessionId) {
  if (sessionId === liveArmedSession) return;
  liveArmedSession = sessionId;
  removeQueued(job => job.source === 'live', 'session_cleared');
  playbackUI();
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function updateProgress() {
  const dur = video.duration;
  const cur = video.currentTime;
  const pct = Number.isFinite(dur) && dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
  $('progress-fill').style.width = pct.toFixed(2) + '%';
  $('timecode').textContent = formatTime(cur) + ' / ' + formatTime(dur);
}

function renderQueue() {
  $('queue').textContent = '等待队列 ' + queue.length;
  const container = $('queue-items');
  const clearBtn = $('clear-queue');
  if (!queue.length) {
    container.replaceChildren(el('span', 'queue-empty', '空闲 · 播完当前片段后继续待机轮播'));
    clearBtn.hidden = true;
    return;
  }
  clearBtn.hidden = false;
  container.replaceChildren(...queue.map((job, idx) => {
    const chip = el('button', 'queue-chip');
    chip.type = 'button';
    chip.title = '点击移出队列';
    chip.append(el('span', '', job.clipName));
    const closeMark = el('span', '', '×');
    closeMark.setAttribute('aria-hidden', 'true');
    chip.append(closeMark);
    chip.onclick = () => {
      playbackResult(queue.splice(idx, 1)[0], 'skipped');
      playbackUI();
    };
    return chip;
  }));
}

function playbackUI() {
  $('clipname').textContent = active || (playbackOwner ? '等待素材' : '当前标签未播放');
  const mode = $('mode');
  mode.textContent = !playbackOwner ? '等待主控' : response ? '事件响应' : (outputWindow ? '输出轮播' : '待机轮播');
  mode.classList.toggle('is-response', response);
  $('stage-status').textContent = !playbackOwner ? '等待主控' : !active ? '无可用素材' :
    (paused ? '已暂停' : (response ? '响应插播中' : mode.textContent + '中'));

  const onair = document.querySelector('.onair');
  if (onair) onair.classList.toggle('is-paused', !playbackOwner || paused);
  $('air').textContent = !playbackOwner ? '观察模式' : paused ? '已暂停' : '直播中';

  $('play').innerHTML = icon(!playbackOwner || paused ? 'play' : 'pause');
  $('play').title = !playbackOwner ? '当前标签未取得播放主控' : paused ? (active ? '继续播放' : '重试播放') : '暂停播放';
  $('play').setAttribute('aria-label', $('play').title);

  $('sound').innerHTML = icon(monitorMuted ? 'mute' : 'sound');
  $('sound').title = monitorMuted ? '开启素材原声' : '静音素材原声';
  $('sound').setAttribute('aria-label', $('sound').title);

  renderQueue();
}

function startPlayback() {
  const ticket = seq;
  video.play().catch(err => {
    if (ticket !== seq || err.name === 'AbortError') return;
    if (err.name === 'NotAllowedError') {
      paused = true;
      playbackUI();
      log('等待播放', '点击监视器下方的播放按钮启动画面');
    }
  });
}

function next() {
  if (!playbackOwner) return;
  let job = '';
  activeJob = null;
  activeJobStarted = false;
  while (queue.length && !job) {
    const candidate = queue.shift();
    if (candidate.expiresAt && candidate.expiresAt <= Date.now()) playbackResult(candidate, 'expired');
    else if (candidate.source === 'live' && candidate.sessionId !== liveArmedSession) playbackResult(candidate, 'session_cleared');
    else if (candidate.pool && !(candidate.clipName = chooseClip(candidate.key,candidate.pool))) playbackResult(candidate, 'media_error');
    else if (!clips.has(candidate.clipName) || failed.has(candidate.clipName)) playbackResult(candidate, 'media_error');
    else if (candidate.source === 'live' && cooling(candidate.type,Date.now())) playbackResult(candidate, 'rate_limited');
    else {
      activeJob = candidate;
      job = candidate.clipName;
    }
  }
  response = !!job;
  if (!job) {
    let choices = [...new Set(config.idle)].filter(n => clips.has(n) && !failed.has(n));
    if (choices.length > 1) choices = choices.filter(n => n !== lastIdle);
    job = choices[Math.floor(Math.random() * choices.length)];
    lastIdle = job;
  }
  active = job || '';
  seq++;
  if (!job) {
    paused = true;
    video.pause();
    if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
    updateProgress();
    playbackUI();
    return;
  }
  video.src = clips.get(job).url;
  updateProgress();
  playbackUI();
  if (!paused) startPlayback();
}

video.onended = () => {
  playbackResult(activeJob, 'finished');
  next();
};
video.addEventListener('playing', () => {
  if (!activeJob || activeJobStarted) return;
  activeJobStarted = true;
  if (activeJob.pool) lastClipByRule.set(activeJob.key,activeJob.clipName);
  if (activeJob.source === 'live') lastLivePlay.set(activeJob.type,Date.now());
  playbackResult(activeJob, 'playing');
});
video.addEventListener('timeupdate', updateProgress);
video.addEventListener('loadedmetadata', () => {
  if (active && clipMeta.has(active) && Number.isFinite(video.duration)) {
    clipMeta.get(active).duration = video.duration;
  }
  updateProgress();
});
video.onerror = () => {
  if (active) {
    failed.add(active);
    log('素材无法播放', active);
    if (activeJob?.pool && !activeJobStarted && chooseClip(activeJob.key,activeJob.pool)) queue.unshift(activeJob);
    else playbackResult(activeJob, 'media_error');
    next();
  }
};

$('play').onclick = () => {
  if (!playbackOwner) return;
  paused = !paused;
  if (paused) {
    video.pause();
    removeQueued(job => job.source === 'live', 'paused');
  }
  else if (!active) { failed.clear(); next(); }
  else startPlayback();
  playbackUI();
};

$('next-clip').onclick = () => {
  if (!playbackOwner || !clips.size) return;
  playbackResult(activeJob, 'skipped');
  paused = false;
  next();
};

$('clear-queue').onclick = () => {
  removeQueued(() => true, 'skipped');
  playbackUI();
  toast('已清空待播响应队列');
};

function setMonitorMuted(muted) {
  monitorMuted = muted;
  if (monitorGain) monitorGain.gain.value = muted ? 0 : 1;
  else video.muted = muted;
  playbackUI();
}

$('sound').onclick = () => setMonitorMuted(!monitorMuted);

/* ---------- Clean Output Window ---------- */
$('open-output').onclick = () => {
  if (!playbackOwner) return;
  if (outputWindow && !outputWindow.closed) {
    outputWindow.focus();
    return;
  }

  const height = Math.min(1280, Math.floor((screen.availHeight - 100) / 16) * 16);
  const view = window.open('', 'livestudio-output', `popup,width=${height * 9 / 16},height=${height}`);
  if (!view) {
    toast('请允许此页面弹出窗口，再打开竖屏输出', 'warn');
    return;
  }

  const doc = view.document;
  doc.documentElement.lang = 'zh-CN';
  doc.title = 'LiveStudio · 竖屏输出';
  doc.body.replaceChildren($('output-template').content.cloneNode(true));
  const canvas = doc.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  outputCanvas = canvas;
  const previousMute = monitorMuted;
  const previousPreviewMute = previewVideo.muted;
  outputWindow = view;
  $('output-label').textContent = '定位输出窗口';
  previewVideo.muted = true;
  setMonitorMuted(false);
  paused = false;
  if (!active) {
    failed.clear();
    next();
  } else startPlayback();
  playbackUI();

  // Use the output window's paint cycle when the workbench is in the background.
  // Keep a timer for capture software that can read an occluded output window.
  let lastSequence = -1, lastTime = -1, lastPaintAt = -Infinity;
  function paint() {
    if (!active) {
      if (lastSequence !== -1) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        lastSequence = -1;
      }
    } else if (video.readyState >= 2 && video.videoWidth && (seq !== lastSequence || video.currentTime !== lastTime)) {
      const now = performance.now();
      if (seq === lastSequence && now - lastPaintAt < 1000 / 30 - 2) return;
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const width = video.videoWidth * scale, height = video.videoHeight * scale;
      ctx.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      lastSequence = seq;
      lastTime = video.currentTime;
      lastPaintAt = now;
      lastCanvasFrameAt = Date.now();
    }
  }
  let paintFrame;
  function paintOnFrame() {
    paint();
    paintFrame = view.requestAnimationFrame(paintOnFrame);
  }
  paint();
  paintFrame = view.requestAnimationFrame(paintOnFrame);
  const paintTimer = setInterval(paint, 1000 / 30);

  const closeOutput = () => view.close();
  window.addEventListener('pagehide', closeOutput);
  view.addEventListener('pagehide', () => {
    view.cancelAnimationFrame(paintFrame);
    clearInterval(paintTimer);
    window.removeEventListener('pagehide', closeOutput);
    outputWindow = null;
    outputCanvas = null;
    lastCanvasFrameAt = null;
    $('output-label').textContent = '竖屏输出';
    previewVideo.muted = previousPreviewMute;
    setMonitorMuted(previousMute);
  }, { once: true });
};

/* ---------- Activity Logs ---------- */
function applyLogFilter() {
  const list = $('logs');
  let visible = 0;
  for (const row of list.children) {
    const match = logFilter === 'all' || row.dataset.triggered === '1';
    row.classList.toggle('is-filtered-out', !match);
    if (match) visible++;
  }
  const empty = $('logs-empty');
  if (empty) {
    empty.hidden = visible > 0;
    empty.textContent = !list.children.length
      ? '暂无互动记录，可通过上方模拟器或快捷键 1–4 触发测试。'
      : '暂无触发视频的互动记录。';
  }
  $('log-stats').textContent = logFilter === 'all'
    ? '最近 ' + list.children.length + ' 条'
    : '已触发 ' + visible + ' / ' + list.children.length + ' 条';
}

function log(title, detail, type = 'film', triggeredClip = '') {
  const row = el('li');
  row.dataset.triggered = triggeredClip ? '1' : '0';
  const badge = el('span', 'tile ' + ({ userplus: 'rose', heart: 'amber' }[type] || 'mint'));
  badge.innerHTML = icon(type);

  const body = el('div', 'log-body');
  const heading = el('strong', '', title);
  if (triggeredClip) heading.append(el('span', 'log-pill', '→ ' + triggeredClip));
  body.append(heading, el('p', '', detail));

  row.append(badge, body, el('time', 'timestamp', new Date().toLocaleTimeString('zh-CN', { hour12: false })));
  $('logs').prepend(row);
  if ($('logs').children.length > 80) $('logs').lastChild.remove();
  applyLogFilter();
}

$('log-filter').querySelectorAll('button').forEach(btn => {
  btn.onclick = () => {
    logFilter = btn.dataset.filter;
    $('log-filter').querySelectorAll('button').forEach(b => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    applyLogFilter();
  };
});

$('clear').onclick = () => {
  $('logs').replaceChildren();
  applyLogFilter();
};

/* ---------- Event Simulator & Dispatch ---------- */
const normalize = s => s.toLowerCase().replace(/[\s\p{P}]/gu, '');
const words = s => s.split(/[,，、\n]/).map(x => x.trim()).filter(Boolean);
const aliases = ['小橘', '山山', '小林', '阿宁', '晚风'];
let serial = 0;

const lastClipByRule = new Map();
function poolFor(first, extra = []) {
  return [...new Set([first, ...extra].filter(Boolean))];
}
function chooseClip(key, pool) {
  const start = pool.indexOf(lastClipByRule.get(key)) + 1;
  for (let i = 0; i < pool.length; i++) {
    const name = pool[(start + i) % pool.length];
    if (clips.has(name) && !failed.has(name)) return name;
  }
  return '';
}
function actionSettings(type, saved) {
  return {video: saved?.video !== false, voice: saved?.voice ?? (type === 'gift'), text: saved?.text || ''};
}
function matchInteraction(type, msg = '', rule, giftId, giftName) {
  const normalized = normalize(msg);
  if (type === 'chat' && !rule) rule = config.comments.find(r =>
    words(r.words).some(w => normalize(w) && normalized.includes(normalize(w))) &&
    (r.actions?.voice || (r.actions?.video !== false && poolFor(r.clip,r.extra).length)));
  const giftKey = type === 'gift' && [giftId, giftName].find(k => k &&
    (Object.hasOwn(config.gifts,k) || Object.hasOwn(config.giftActions,k)));
  const giftPool = giftKey && Object.hasOwn(config.gifts,giftKey) && config.gifts[giftKey];
  const actions = actionSettings(type, rule?.actions || (giftKey && Object.hasOwn(config.giftActions,giftKey)
    ? config.giftActions[giftKey] : config.actions[type]));
  const key = rule || (giftPool ? 'gift:' + giftKey : type);
  const pool = giftPool || (type === 'chat' ? poolFor(rule?.clip,rule?.extra) : poolFor(config[type],config.pools[type]));
  return { key, pool, actions, clipName: actions.video ? chooseClip(key,pool) || pool[0] || '' : '',
    rule:rule?.words || (pool.length || actions.voice ? type : '') };
}

function enqueueInteraction(event, source, match) {
  const { clipName } = match;
  if (!playbackOwner) return 'observer';
  if (!match.actions.video) return 'video_disabled';
  if (!clipName) return 'no_match';
  if (!clips.has(clipName) || failed.has(clipName)) return 'media_error';
  const now = Date.now();
  let expiresAt = null;
  if (source === 'live') {
    if (paused) return 'paused';
    if (event.sessionId !== liveArmedSession) return 'observe';
    expiresAt = interactionExpiry(event, now);
    if (expiresAt <= now) return 'expired';
    removeQueued(job => job.expiresAt && job.expiresAt <= now, 'expired');
    if (cooling(event.type,now)) return 'rate_limited';
    if (event.type === 'join' && (queue.some(job => job.source === 'live' && job.type === 'join') ||
        (activeJob?.source === 'live' && activeJob.type === 'join' && !activeJobStarted))) return 'rate_limited';
    if (queue.filter(job => job.source === 'live').length >= 3) return 'queue_full';
  }
  const job = {
    jobId: 'job-' + (++jobSerial), clipName, pool:match.pool, key:match.key, source, eventId: event.eventId,
    sessionId: event.sessionId, type: event.type, queuedAt: now, expiresAt
  };
  queue.push(job);
  playbackResult(job, 'queued');
  playbackUI();
  return 'queued';
}

function interactionExpiry(event, now = Date.now()) {
  const received = Date.parse(event.receivedAt);
  const occurred = Date.parse(event.occurredAt);
  const clock = Number.isFinite(received) ? Math.min(received, now) : now;
  return Math.min(clock, Number.isFinite(occurred) ? occurred : clock) + 20000;
}

let jobSerial = 0, simulatedLikes = 0;
function dispatch(type, msg = '', gift) {
  if (!playbackOwner) return '';
  const user = gift?.sender || aliases[serial % aliases.length];
  serial++;
  const info = {
    join: ['进入了直播间', '观众进场', 'enter'],
    follow: ['关注了主播', '关注主播', 'userplus'],
    like: ['点了赞', '观众点赞', 'heart'],
    gift: ['送出' + (gift?.name || '大火箭'),'礼物','heart'], share: ['分享了直播间','分享','share'],
    chat: [msg, '观众弹幕', 'chat']
  }[type];

  roomActivity.show(type, user, info[0]);
  const data = type === 'gift' ? {name: gift?.name || '大火箭', giftId: gift?.giftId || '', count: 1} : {text: msg};
  const match = matchInteraction(type, msg, undefined, data.giftId, data.name);
  const event = { type, eventId: 'manual-' + serial, source: 'simulator', actor: { name: user }, data, receivedAt: new Date().toISOString() };
  const belowThreshold = !liveArmedSession && type === 'like' && ++simulatedLikes < config.likeThreshold;
  if (type === 'like' && !belowThreshold) simulatedLikes = 0;
  const outcome = liveArmedSession ? 'observe' : belowThreshold ? 'observation_only' : enqueueInteraction(event, 'manual', match);
  if (!liveArmedSession && !belowThreshold && ((gift && match.actions.video) || match.actions.voice)) {
    setMonitorMuted(false);
    paused = false;
    if (!active) next();
    else if (video.paused && !video.ended) startPlayback();
  }
  const queuedClip = outcome === 'queued' ? match.clipName : '';
  const result = queuedClip ? '已入队 · ' + queuedClip :
    outcome === 'media_error' ? '素材不可用' : liveArmedSession ? '仅调试' :
    belowThreshold ? '未达到累计点赞数' : match.actions.voice ? '按规则调度场控' : '仅画面互动';
  window.dispatchEvent(new CustomEvent('studio-simulator-result', { detail: { event, match, outcome } }));
  log(info[1], user + ' ' + info[0] + ' · ' + result, info[2], queuedClip);
  return queuedClip;
}

function syncSimulatorMeta() {
  const giftNames = new Set(['大火箭','玫瑰','小心心',...Object.keys(config.gifts),...Object.keys(config.giftActions)]);
  $('sim-gift-names').replaceChildren(...[...giftNames].filter(name => !/^\d+$/.test(name)).map(name => new Option(name,name)));
  for (const key of ['join', 'follow', 'like', 'share']) {
    const target = document.querySelector(`[data-target-for="${key}"]`);
    if (!target) continue;
    const clip = config[key];
    const valid = clip && clips.has(clip);
    const outputs = actionSettings(key,config.actions[key]);
    target.textContent = [outputs.video && valid && clip, outputs.voice && '场控'].filter(Boolean).join(' + ') || '仅画面互动';
    target.classList.toggle('has-clip', Boolean(valid));
  }
}

document.querySelectorAll('[data-event]').forEach(b => {
  b.onclick = () => dispatch(b.dataset.event);
});
$('sim-gift-form').onsubmit = e => {
  e.preventDefault();
  const name = $('sim-gift-name').value.trim(), sender = $('sim-gift-sender').value.trim();
  if (name && sender) dispatch('gift', '', {name, sender, giftId: $('sim-gift-id').value.trim()});
};

for (const prefix of ['sim', 'room']) {
  $(prefix + '-form').onsubmit = e => {
    e.preventDefault();
    const input = $(prefix + '-msg');
    const msg = input.value.trim();
    if (msg) {
      if (prefix === 'sim') dispatch('chat', msg);
      else roomActivity.show('chat', '我', msg);
      input.value = '';
    }
  };
}

$('follow').onclick = () => {
  followed = !followed;
  $('follow').textContent = followed ? '已关注' : '关注';
  $('follow').setAttribute('aria-pressed', followed);
  if (followed) roomActivity.show('follow', '我', '关注了主播');
};

$('like').onclick = () => roomActivity.show('like', '我', '点了赞');

let lastTap = 0;
video.onpointerup = () => {
  const now = performance.now();
  if (lastTap && now - lastTap < 360) {
    roomActivity.show('like', '我', '点了赞');
    lastTap = 0;
  } else lastTap = now;
};

function presets() {
  const box = $('presets');
  box.replaceChildren();
  const validRules = config.comments.filter(r => words(r.words).length && (r.actions?.voice || (r.actions?.video !== false && clips.has(r.clip))));
  if (!validRules.length) {
    box.append(el('span', 'section-tip', '暂无可触发的弹幕规则'));
    return;
  }
  validRules.forEach(r => {
    const msg = words(r.words)[0];
    const btn = el('button');
    btn.type = 'button';
    btn.title = [r.actions?.video !== false && r.clip, r.actions?.voice && '场控播报'].filter(Boolean).join(' + ');
    btn.append(el('span', 'preset-dot'), el('span', '', msg));
    btn.onclick = () => dispatch('chat', msg);
    box.append(btn);
  });
}

/* ---------- Simulated Livestream Overlay & Audience View ---------- */
function setSimulated(on) {
  $('room').classList.toggle('is-simulated', on);
  const btn = $('toggle-sim');
  if (btn) {
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? '隐藏直播间模拟画面，恢复原始视频' : '展示直播间模拟画面';
  }
}

$('toggle-sim').onclick = () => setSimulated(!$('room').classList.contains('is-simulated'));

function expand(open) {
  $('stage').classList.toggle('expanded', open);
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) {
    const simulated = $('room').classList.contains('is-simulated');
    $(simulated ? 'leave-view' : 'exit-view').focus();
  } else {
    $('enlarge').focus();
  }
}

$('enlarge').onclick = () => expand(true);
$('exit-view').onclick = () => expand(false);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('stage').classList.contains('expanded')) {
    expand(false);
    return;
  }
  if ($('studio').hidden || $('media-preview-dialog').open) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const map = { '1': 'join', '2': 'follow', '3': 'like', '4': 'share' };
  if (map[e.key]) {
    e.preventDefault();
    dispatch(map[e.key]);
  }
});

/* ---------- Helpers for Rules & Media ---------- */
function splitClipLabel(name) {
  const match = name.match(/^(.+?)（([^）]+)）$/);
  return match ? { title: match[1], sub: match[2] } : { title: name, sub: '' };
}

function poolEditor(first, extra, update, disclosureKey = '') {
  const box = el('details', 'pool-disclosure');
  if (disclosureKey) box.dataset.disclosureKey = disclosureKey;
  const selected = poolFor(first, extra);
  const summary = el('summary', 'pool-summary');
  const titleEl = el('span', 'pool-summary-title', '切片池');
  const countEl = el('span', 'pool-summary-count', selected.length + ' 段');
  summary.append(titleEl, countEl);
  box.append(summary);

  const grid = el('div', 'pool-grid');
  for (const name of new Set([...selected, ...clips.keys()])) {
    const label = el('label', 'pool-option');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = selected.includes(name);
    check.onchange = () => {
      if (check.checked) selected.push(name);
      else selected.splice(selected.indexOf(name), 1);
      update([...selected]);
      countEl.textContent = selected.length + ' 段';
      save();
      presets();
    };
    const info = el('span', 'pool-option-text');
    const parts = splitClipLabel(name);
    info.append(el('strong', '', parts.title));
    const subText = [parts.sub, config.lines[name]].filter(Boolean).join(' · ');
    if (subText) info.append(el('small', '', subText));
    label.append(check, makeThumb(name, 'pool-thumb'), info);
    grid.append(label);
  }
  box.append(grid);
  return box;
}

function makeThumb(name, cls) {
  const c = clips.get(name);
  if (!c) {
    const placeholder = el('div', cls);
    return placeholder;
  }
  const node = el(c.poster ? 'img' : 'video', cls);
  if (c.poster) {
    node.alt = '';
    node.src = c.poster;
  }
  else {
    node.muted = true;
    node.playsInline = true;
    node.preload = 'metadata';
    node.src = c.url.startsWith('/demo/') ? c.url + '#t=0.05' : c.url;
  }
  return node;
}

function getClipRefs(name) {
  const refs = [];
  if (config.idle.includes(name)) refs.push('待机轮播');
  for(const [key,title] of Object.entries({join:'观众进场',follow:'关注主播',like:'观众点赞',gift:'礼物',share:'分享'})){
    if(poolFor(config[key],config.pools[key]).includes(name)) refs.push(title);
  }
  if(Object.values(config.gifts).some(pool=>pool.includes(name))) refs.push('专属礼物');
  const dmCount = config.comments.filter(r => poolFor(r.clip,r.extra).includes(name)).length;
  if (dmCount) refs.push('弹幕规则 ×' + dmCount);
  return refs;
}

function updateNavCounts() {
  const rulesBadge = $('nav-rules-count');
  const mediaBadge = $('nav-media-count');
  if (rulesBadge) rulesBadge.textContent = String(config.comments.length);
  if (mediaBadge) mediaBadge.textContent = String(clips.size);
}

function downloadLocal(href, name) {
  const link = el('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
}

function cleanPools(value) {
  return Object.fromEntries(Object.entries(value || {}).filter(([,v])=>Array.isArray(v) && v.every(n=>typeof n==='string')));
}
function cleanAction(value) {
  if (!value || typeof value !== 'object') return undefined;
  return Object.fromEntries(Object.entries(value).filter(([key,v]) =>
    ((key === 'video' || key === 'voice') && typeof v === 'boolean') || (key === 'text' && typeof v === 'string' && v.length <= 160)));
}
function cleanActions(value) {
  return Object.fromEntries(Object.entries(value || {}).map(([k,v])=>[k,cleanAction(v)]).filter(([,v])=>v));
}
function ruleConfig(value) {
  if (!value || !Array.isArray(value.idle) || !value.idle.length || !Array.isArray(value.comments)) return null;
  const isText = item => typeof item === 'string';
  if (!value.idle.every(isText) || ![value.join, value.follow, value.like].every(isText) ||
      !value.comments.every(rule => isText(rule?.words) && isText(rule?.clip))) return null;
  return {
    cooldowns: {join:10,...Object.fromEntries(Object.entries(value.cooldowns || {}).filter(([,n])=>Number.isFinite(n) && n>=0))},
    pools: cleanPools(value.pools), gifts: cleanPools(value.gifts),
    actions: cleanActions(value.actions), giftActions: cleanActions(value.giftActions),
    lines: Object.fromEntries(Object.entries(value.lines || {}).filter(([,v])=>typeof v==='string')),
    likeThreshold: Math.max(1, Math.floor(Number(value.likeThreshold)||10)),
    gift: typeof value.gift==='string'?value.gift:'', share:typeof value.share==='string'?value.share:'',
    idle: [...new Set(value.idle)], join: value.join, follow: value.follow, like: value.like,
    comments: value.comments.map(({ words, clip, extra, intent, actions }) => ({ words, clip, extra:Array.isArray(extra)?extra.filter(isText):[], intent:isText(intent)?intent:'', actions:cleanAction(actions) }))
  };
}

function showMissingRules() {
  const missing = [ ...new Set([ ...config.idle, config.join, config.follow, config.like,
    config.share,config.gift,...Object.values(config.gifts).flat(),...Object.values(config.pools).flat(),...config.comments.flatMap(rule => poolFor(rule.clip,rule.extra)) ].filter(name => name && !clips.has(name))) ];
  if (missing.length) toast('尚未找到素材：' + missing.join('、'), 'warn');
  else toast('规则引用的素材已齐全');
}

function ruleTransfer() {
  const actions = el('div', 'live-inline');
  const exportButton = el('button', 'btn-secondary', '导出规则');
  exportButton.type = 'button';
  exportButton.onclick = () => {
    const blob = new Blob([JSON.stringify({ v: 1, rules: config }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    downloadLocal(url, 'LiveStudio-互动规则.json');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importInput = el('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.hidden = true;
  importInput.onchange = async () => {
    const file = importInput.files[0];
    importInput.value = '';
    if (!file || !playbackOwner) return;
    try {
      const data = JSON.parse(await file.text());
      const nextConfig = data.v === 1 && ruleConfig(data.rules);
      if (!nextConfig) throw new Error('格式不正确');
      config = nextConfig;
      save();
      presets();
      rules();
      showMissingRules();
      if (!active && config.idle.some(name => clips.has(name) && !failed.has(name))) next();
    } catch (error) {
      toast('规则导入失败：' + error.message, 'warn');
    }
  };
  const importButton = el('button', 'btn-secondary', '导入规则');
  importButton.type = 'button';
  importButton.disabled = !playbackOwner;
  importButton.onclick = () => importInput.click();
  const checkButton = el('button', 'btn-secondary', '检查缺失素材');
  checkButton.type = 'button';
  checkButton.onclick = showMissingRules;
  actions.append(exportButton, importButton, checkButton, importInput);
  return actions;
}

/* ---------- Rules Configuration View ---------- */
function outputEditor(settings, update) {
  const box = el('div','rule-output-editor'), choices = el('div','event-params-row');
  const line = el('input');
  line.type = 'text'; line.maxLength = 160;
  line.setAttribute('aria-label','场控台词');
  line.placeholder = '默认自动播报，可用 {昵称}、{礼物} 自定义台词';
  line.value = settings.text; line.hidden = !settings.voice;
  function change(key, value) {
    settings = {...settings, [key]:value};
    update(settings); save(); presets();
    line.hidden = !settings.voice;
  }
  for (const [key, title] of [['video','视频切片'], ['voice','场控播报']]) {
    const label = el('label','live-check toggle-pill'), check = el('input');
    check.type = 'checkbox'; check.checked = settings[key];
    check.onchange = () => change(key,check.checked);
    label.append(check,el('span','',title)); choices.append(label);
  }
  line.onchange = () => change('text',line.value.trim());
  box.append(choices,line);
  return box;
}

function rules() {
  const box = $('rules');
  const openDisclosures = new Set(
    [...box.querySelectorAll('details[open][data-disclosure-key]')].map(d => d.dataset.disclosureKey)
  );
  const header = el('div', 'view-header');
  const headerText = el('div');
  headerText.append(el('h1', '', '互动规则配置'), el('p', '', '为互动事件选择视频切片、场控播报和回应台词。'));
  const recall = el('button', 'btn-secondary', '待补充问法');
  recall.type = 'button';
  recall.onclick = () => {
    switchTab('interaction');
    $('miss-refresh').click();
    requestAnimationFrame(() => $('miss-refresh').scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  const headerActions = ruleTransfer();
  headerActions.classList.add('view-actions');
  headerActions.prepend(recall);
  header.append(headerText, headerActions);

  // 1. Idle Pool Card
  const idleCard = el('section', 'settings-card');
  const idleHead = el('div', 'settings-card-head');
  const idleTitleWrap = el('div');
  idleTitleWrap.append(el('h2', '', '待机轮播素材池'), el('p', '', '无互动事件排队时，随机轮播勾选的待机片段（至少保留 1 段）。'));
  const idleChip = el('span', 'count-chip', '已启用 ' + config.idle.length + ' / ' + clips.size + ' 段');
  idleHead.append(idleTitleWrap, idleChip);

  const idleGrid = el('div', 'idle-grid');
  for (const n of clips.keys()) {
    const label = el('label', 'idle-option');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = config.idle.includes(n);
    cb.onchange = () => {
      if (!cb.checked && config.idle.length <= 1) {
        cb.checked = true;
        toast('请至少保留一段待机视频', 'warn');
        return;
      }
      config.idle = cb.checked ? [...config.idle, n] : config.idle.filter(x => x !== n);
      idleChip.textContent = '已启用 ' + config.idle.length + ' / ' + clips.size + ' 段';
      save();
      if (!response && !config.idle.includes(active)) next();
    };
    const parts = splitClipLabel(n);
    const nameWrap = el('span', 'idle-option-text');
    nameWrap.append(el('strong', 'idle-option-name', parts.title));
    if (parts.sub) nameWrap.append(el('small', 'idle-option-sub', parts.sub));
    label.append(cb, makeThumb(n, 'idle-thumb'), nameWrap);
    idleGrid.append(label);
  }
  idleCard.append(idleHead, idleGrid);

  // 2. Basic Interaction Events Card
  const eventCard = el('section', 'settings-card');
  const eventHead = el('div', 'settings-card-head');
  const eventTitleWrap = el('div');
  eventTitleWrap.append(el('h2', '', '基础观众互动响应'), el('p', '', '在工作台触发快捷互动或连接直播间时，按配置的切片池与冷却策略自动插播。'));
  eventHead.append(eventTitleWrap);

  const eventGrid = el('div', 'event-grid');
  const eventMeta = [
    { key: 'join', title: '观众进场', desc: '新观众进入直播间', tile: 'mint', iconName: 'enter' },
    { key: 'follow', title: '关注主播', desc: '观众点击关注按钮', tile: 'rose', iconName: 'userplus' },
    { key: 'like', title: '观众点赞', desc: '观众发送点赞互动', tile: 'amber', iconName: 'heart' },
    { key: 'gift', title: '礼物感谢', desc: '按礼物事件响应', tile: 'rose', iconName: 'heart' },
    { key: 'share', title: '分享直播间', desc: '已识别的分享动作', tile: 'mint', iconName: 'share' }
  ];
  for (const item of eventMeta) {
    const card = el('div', 'event-card' + (item.key === 'gift' ? ' is-gift' : ''));
    const top = el('div', 'event-card-top');
    const tile = el('span', 'tile ' + item.tile);
    tile.innerHTML = icon(item.iconName);
    const metaText = el('div', 'event-card-title');
    metaText.append(el('strong', '', item.title), el('small', '', item.desc));
    const testBtn = el('button', 'btn-secondary btn-sm', '试触发');
    testBtn.type = 'button';
    testBtn.onclick = () => {
      const triggered = dispatch(item.key);
      toast(triggered ? '已调度切片：' + triggered : '已触发「' + item.title + '」');
    };
    top.append(tile, metaText, testBtn);

    const ctrl = el('div', 'event-card-controls');
    const paramsRow = el('div', 'event-params-row');
    const cooldownField = el('label', 'inline-field');
    const cooldown = el('input');
    cooldown.type = 'number';
    cooldown.min = 0;
    cooldown.value = config.cooldowns[item.key] || 0;
    cooldown.onchange = () => { config.cooldowns[item.key] = Math.max(0, Number(cooldown.value) || 0); save(); };
    cooldownField.append(el('span', '', '切片冷却（秒）'), cooldown);
    paramsRow.append(cooldownField);

    if (item.key === 'like') {
      const countField = el('label', 'inline-field');
      const count = el('input');
      count.type = 'number';
      count.min = 1;
      count.value = config.likeThreshold;
      count.onchange = () => {
        config.likeThreshold = Math.max(1, Math.floor(Number(count.value) || 10));
        count.value = config.likeThreshold;
        save();
      };
      countField.append(el('span', '', '累计点赞数'), count);
      paramsRow.append(countField);
    }

    let refreshGift;
    ctrl.append(
      paramsRow,
      outputEditor(actionSettings(item.key,config.actions[item.key]), value => {
        config.actions[item.key] = value;
        if (refreshGift) refreshGift();
      }),
      poolEditor(config[item.key], config.pools[item.key], pool => {
        config[item.key] = pool[0] || '';
        config.pools[item.key] = pool.slice(1);
      }, 'event:' + item.key)
    );

    if (item.key === 'gift') {
      const giftBox = el('div', 'gift-pool-box');
      const giftRow = el('div', 'gift-pool-row');
      const id = el('input');
      id.placeholder = '礼物名称或 ID，如大火箭';
      id.maxLength = 60;
      id.setAttribute('aria-label', '礼物名称或 ID');
      const known = el('datalist'); known.id = 'rule-gift-keys';
      const refreshKeys = () => known.replaceChildren(...[...new Set(['大火箭','玫瑰',...Object.keys(config.gifts),...Object.keys(config.giftActions)])].map(k=>new Option(k,k)));
      refreshKeys(); id.setAttribute('list', known.id);
      const edit = el('button', 'btn-secondary btn-sm', '配置专属规则');
      edit.type = 'button';
      const slot = el('div', 'gift-pool-slot');
      let key = '';
      refreshGift = () => {
        if (!key) return;
        const clear = el('button','text-btn danger','恢复通用规则'); clear.type = 'button';
        clear.onclick = () => {
          delete config.gifts[key]; delete config.giftActions[key];
          key = ''; slot.replaceChildren(); refreshKeys(); save();
        };
        slot.replaceChildren(el('strong','','专属规则 · ' + key),
          outputEditor(actionSettings('gift',config.giftActions[key] || config.actions.gift),
            value => { config.giftActions[key] = value; refreshKeys(); }),
          el('small','section-tip','专属切片池为空时使用通用礼物池。'),poolEditor('', config.gifts[key], pool => {
          if (pool.length) config.gifts[key] = pool;
          else delete config.gifts[key];
          refreshKeys();
        }), clear);
      };
      edit.onclick = () => {
        const entered = id.value.trim();
        if (!entered || Object.hasOwn(Object.prototype,entered)) return toast('请输入有效的礼物名称或 ID','warn');
        key = entered; refreshGift();
      };
      giftRow.append(id, known, edit);
      giftBox.append(giftRow, slot);
      ctrl.append(giftBox);
    }

    card.append(top, ctrl);
    eventGrid.append(card);
  }
  eventCard.append(eventHead, eventGrid);

  // 3. Danmaku Keyword Rules Card
  const dmCard = el('section', 'settings-card');
  const dmHead = el('div', 'settings-card-head');
  const dmTitleWrap = el('div');
  dmTitleWrap.append(el('h2', '', '弹幕关键词路由'), el('p', '', '弹幕包含任一关键词时触发（多个关键词用逗号或顿号隔开），按从上到下顺序优先匹配。'));
  const addBtn = el('button', 'btn-primary', '＋ 添加弹幕规则');
  addBtn.type = 'button';
  addBtn.onclick = () => {
    config.comments.push({ words: '', clip: '' });
    save();
    rules();
    box.querySelector('.rule-row:last-child input')?.focus();
  };
  dmHead.append(dmTitleWrap, addBtn);

  const list = el('div', 'rules-list');
  config.comments.forEach((r, i) => {
    const row = el('div', 'rule-row');
    const idxBadge = el('span', 'rule-index', String(i + 1));

    const kwCol = el('div', 'rule-keywords-col');
    const input = el('input');
    input.type = 'text';
    input.placeholder = '输入触发关键词，例如：你是不是AI，你是AI吗';
    input.value = r.words;
    input.setAttribute('aria-label', '规则 ' + (i + 1) + ' 关键词');
    const tagBox = el('div', 'keyword-tags');

    function renderTags() {
      const parsed = words(input.value);
      if (!parsed.length) {
        tagBox.replaceChildren(el('span', 'kw-empty', '未填写关键词，本条规则暂不会命中'));
      } else {
        tagBox.replaceChildren(...parsed.map(w => el('span', 'kw-tag', w)));
      }
    }
    renderTags();
    input.oninput = () => {
      r.words = input.value;
      renderTags();
      save();
      presets();
    };
    kwCol.append(input, tagBox);

    const clipCol = el('div', 'rule-clip-col');
    const intent = el('input');
    intent.placeholder = '回应意图与适用场景（供语义模型参考）';
    intent.setAttribute('aria-label', '规则 ' + (i + 1) + ' 回应意图与适用场景');
    intent.value = r.intent || '';
    intent.onchange = () => { r.intent = intent.value; save(); };
    clipCol.append(intent, outputEditor(actionSettings('chat',r.actions), value => { r.actions = value; }),
      poolEditor(r.clip, r.extra, pool => { r.clip = pool[0] || ''; r.extra = pool.slice(1); }, 'rule:' + i));

    const actCol = el('div', 'rule-actions-col');
    const moveUpBtn = el('button', 'rule-order-btn');
    moveUpBtn.type = 'button';
    moveUpBtn.title = '上移优先级';
    moveUpBtn.setAttribute('aria-label', '上移第 ' + (i + 1) + ' 条规则');
    moveUpBtn.innerHTML = icon('arrowUp');
    moveUpBtn.disabled = i === 0;
    moveUpBtn.onclick = () => {
      if (i <= 0) return;
      [config.comments[i - 1], config.comments[i]] = [config.comments[i], config.comments[i - 1]];
      save();
      rules();
      presets();
    };
    const moveDownBtn = el('button', 'rule-order-btn');
    moveDownBtn.type = 'button';
    moveDownBtn.title = '下移优先级';
    moveDownBtn.setAttribute('aria-label', '下移第 ' + (i + 1) + ' 条规则');
    moveDownBtn.innerHTML = icon('arrowDown');
    moveDownBtn.disabled = i === config.comments.length - 1;
    moveDownBtn.onclick = () => {
      if (i >= config.comments.length - 1) return;
      [config.comments[i], config.comments[i + 1]] = [config.comments[i + 1], config.comments[i]];
      save();
      rules();
      presets();
    };
    const testBtn = el('button', 'btn-secondary btn-sm', '测试');
    testBtn.type = 'button';
    testBtn.onclick = () => {
      const firstWord = words(r.words)[0];
      if (!firstWord) {
        toast('请先填写至少一个关键词', 'warn');
        input.focus();
        return;
      }
      const triggered = dispatch('chat', firstWord);
      toast(triggered ? '命中规则 → 已入队：' + triggered : '已发送「' + firstWord + '」（未关联视频）');
    };
    const delBtn = el('button', 'text-btn danger', '删除');
    delBtn.type = 'button';
    delBtn.onclick = () => {
      config.comments.splice(i, 1);
      save();
      rules();
      presets();
      toast('已删除第 ' + (i + 1) + ' 条弹幕规则');
    };
    actCol.append(moveUpBtn, moveDownBtn, testBtn, delBtn);

    row.append(idxBadge, kwCol, clipCol, actCol);
    list.append(row);
  });

  if (!config.comments.length) {
    const emptyMsg = el('p', 'section-tip', '暂无弹幕关键词规则，点击右上角「＋ 添加弹幕规则」创建。');
    emptyMsg.style.padding = '12px 0';
    list.append(emptyMsg);
  }

  dmCard.append(dmHead, list);

  // 4. Clip Scripts Card
  const scriptsCard = el('section', 'settings-card');
  const scripts = el('details', 'scripts-disclosure');
  scripts.dataset.disclosureKey = 'scripts';
  const scriptsSummary = el('summary', 'scripts-summary');
  const scriptsTitle = el('div', 'scripts-summary-text');
  scriptsTitle.append(
    el('strong', '', '素材台词'),
    el('small', '', '填写各切片中的实际对白，供语义匹配模型结合台词判断命中（也可在素材库直接填写）')
  );
  scriptsSummary.append(scriptsTitle, el('span', 'count-chip', '共 ' + clips.size + ' 段'));
  const scriptsGrid = el('div', 'scripts-grid');
  for (const name of clips.keys()) {
    const item = el('label', 'script-row');
    const meta = el('div', 'script-clip-meta');
    const parts = splitClipLabel(name);
    const metaText = el('span', 'script-clip-name');
    metaText.append(el('strong', '', parts.title));
    if (parts.sub) metaText.append(el('small', '', parts.sub));
    meta.append(makeThumb(name, 'pool-thumb'), metaText);
    const input = el('input');
    input.placeholder = '补充切片中的实际台词';
    input.value = config.lines[name] || '';
    input.onchange = () => { config.lines[name] = input.value; save(); };
    item.append(meta, input);
    scriptsGrid.append(item);
  }
  scripts.append(scriptsSummary, scriptsGrid);
  scriptsCard.append(scripts);

  box.replaceChildren(header, idleCard, eventCard, dmCard, scriptsCard);
  for (const key of openDisclosures) {
    const target = box.querySelector(`details[data-disclosure-key="${CSS.escape(key)}"]`);
    if (target) target.open = true;
  }
  if (!playbackOwner) {
    for (const control of box.querySelectorAll('.settings-card input, .settings-card select, .settings-card button')) {
      control.disabled = true;
    }
  }
}

/* ---------- Media Library & Preview Dialog ---------- */
let db;
function loadDB() {
  return new Promise((res, rej) => {
    const req = indexedDB.open('live-studio-media', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips');
    req.onerror = () => rej(req.error);
    req.onsuccess = () => {
      db = req.result;
      res(refreshImportedClips());
    };
  });
}

function refreshImportedClips() {
  return new Promise((res, rej) => {
    const imported = new Map();
    const cursor = db.transaction('clips').objectStore('clips').openCursor();
    cursor.onerror = () => rej(cursor.error);
    cursor.onsuccess = () => {
      const entry = cursor.result;
      if (entry) {
        imported.set(entry.key, entry.value);
        entry.continue();
        return;
      }
      for (const [name, meta] of clipMeta) {
        if (!meta.builtin) URL.revokeObjectURL(clips.get(name).url);
      }
      clips.clear();
      clipMeta.clear();
      const reserved = new Set([...imported.keys(), ...builtinMedia.map(clip => clip.name)]);
      for (const { name, url, poster } of builtinMedia) {
        let label = name;
        let alias = name + '（内置）';
        for (let i = 2; reserved.has(alias); i++) alias = name + '（内置 ' + i + '）';
        // Existing imported clips keep their names and saved rule bindings.
        if (imported.has(name) || getClipRefs(alias).length || Object.hasOwn(config.lines, alias)) label = alias;
        reserved.add(label);
        clips.set(label, { url, poster });
        clipMeta.set(label, { builtin: true, duration: null });
      }
      for (const [name, file] of imported) {
        clips.set(name, { url: URL.createObjectURL(file) });
        clipMeta.set(name, { builtin: false, duration: null, fileName: file.name });
      }
      res();
    };
  });
}

async function importMediaFiles(fileList) {
  if (!playbackOwner) return;
  const files = [...fileList].filter(f => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
  if (!files.length) {
    toast('请选择有效的视频文件（MP4 / WebM / MOV）', 'warn');
    return;
  }
  try {
    if (!db) throw Error('当前浏览器环境不支持本地 IndexedDB 存储');
    let imported = 0;
    for (const file of files) {
      const base = file.name.replace(/\.[^.]+$/, '');
      let name = base, i = 2;
      while (clips.has(name)) name = base + ' (' + i++ + ')';
      await new Promise((res, rej) => {
        const tx = db.transaction('clips', 'readwrite');
        tx.objectStore('clips').add(file, name);
        tx.oncomplete = res;
        tx.onabort = () => rej(tx.error);
      });
      clips.set(name, { url: URL.createObjectURL(file) });
      clipMeta.set(name, { builtin: false, duration: null, fileName: file.name });
      imported++;
    }
    updateNavCounts();
    media();
    toast('成功导入 ' + imported + ' 段本地视频');
  } catch (err) {
    toast('导入失败：' + err.message, 'warn');
  }
}

async function deleteLocalClip(name) {
  const meta = clipMeta.get(name);
  if (!playbackOwner || !meta || meta.builtin) return;
  const refs = getClipRefs(name);
  const refHint = refs.length ? `\n该素材目前绑定在：${refs.join('、')}，删除后将自动解除引用。` : '';
  if (!window.confirm(`确定永久删除本地素材「${name}」吗？${refHint}`)) return;
  try {
    if (db) {
      await new Promise((res, rej) => {
        const tx = db.transaction('clips', 'readwrite');
        tx.objectStore('clips').delete(name);
        tx.oncomplete = res;
        tx.onabort = () => rej(tx.error);
      });
    }
    const entry = clips.get(name);
    if (entry?.url?.startsWith('blob:')) URL.revokeObjectURL(entry.url);
    clips.delete(name);
    clipMeta.delete(name);
    failed.delete(name);

    // Clean up queue and rule references cleanly
    removeQueued(job => job.clipName === name && !job.pool?.some(n=>n!==name && clips.has(n)), 'media_error');
    config.idle = config.idle.filter(x => x !== name);
    if (!config.idle.length && clips.size) {
      config.idle = [clips.keys().next().value];
    }
    for (const key of ['join','follow','like','gift','share']) {
      const pool=poolFor(config[key],config.pools[key]).filter(n=>n!==name);
      config[key]=pool[0] || '';config.pools[key]=pool.slice(1);
    }
    for(const [id,pool] of Object.entries(config.gifts)){
      config.gifts[id]=pool.filter(n=>n!==name);
      if(!config.gifts[id].length) delete config.gifts[id];
    }
    delete config.lines[name];
    for(const rule of config.comments){
      const pool=poolFor(rule.clip,rule.extra).filter(n=>n!==name);
      rule.clip=pool[0] || '';rule.extra=pool.slice(1);
    }
    save();
    presets();

    if (active === name) {
      playbackResult(activeJob, 'media_error');
      next();
    }
    else playbackUI();

    media();
    toast('已删除本地素材「' + name + '」');
  } catch (err) {
    toast('删除失败：' + err.message, 'warn');
  }
}

const previewDialog = $('media-preview-dialog');
const previewVideo = $('preview-dialog-video');
const previewScriptInput = $('preview-dialog-script');
let previewingClip = '';
let mediaFilter = 'all';
let mediaQuery = '';

if (previewScriptInput) {
  previewScriptInput.onchange = () => {
    if (!previewingClip || !playbackOwner) return;
    config.lines[previewingClip] = previewScriptInput.value.trim();
    save();
    if (!$('media').hidden) media();
  };
}

function openMediaPreview(name) {
  const c = clips.get(name);
  if (!c) return;
  previewingClip = name;
  const meta = clipMeta.get(name);
  $('preview-dialog-title').textContent = name;
  const durText = meta?.duration ? ' · 时长 ' + formatTime(meta.duration) : '';
  $('preview-dialog-meta').textContent = (meta?.builtin ? '内置预置素材' : '本地导入素材') + durText;

  if (previewScriptInput) {
    previewScriptInput.value = config.lines[name] || '';
    previewScriptInput.disabled = !playbackOwner;
  }

  const refs = getClipRefs(name);
  const refsBox = $('preview-dialog-refs');
  if (refs.length) {
    refsBox.replaceChildren(...refs.map(r => el('span', 'ref-pill', r)));
  } else {
    refsBox.replaceChildren(el('span', 'ref-pill is-unused', '暂未绑定到任何规则'));
  }

  previewVideo.src = c.url;
  previewDialog.showModal();
  previewVideo.play().catch(() => {});
}

function closeMediaPreview() {
  if (previewDialog.open) previewDialog.close();
}

previewDialog.addEventListener('close', () => {
  previewingClip = '';
  previewVideo.pause();
  previewVideo.removeAttribute('src');
  previewVideo.load();
});
$('preview-dialog-close').onclick = closeMediaPreview;
$('preview-dialog-done').onclick = closeMediaPreview;

// Progressive enhancement fallback for light dismiss in browsers without closedby="any" (e.g. Safari)
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  previewDialog.addEventListener('pointerdown', e => { pressedOutside = isOutside(e, previewDialog); });
  previewDialog.addEventListener('pointerup', e => { if (pressedOutside && isOutside(e, previewDialog)) closeMediaPreview(); });
}

function media() {
  const box = $('media');
  const builtinCount = [...clipMeta.values()].filter(m => m.builtin).length;
  const localCount = clips.size - builtinCount;
  const unusedCount = [...clips.keys()].filter(name => !getClipRefs(name).length).length;

  const header = el('div', 'view-header');
  const titleWrap = el('div');
  titleWrap.append(
    el('h1', '', '视频素材库（' + clips.size + '）'),
    el('p', '', '内置 ' + builtinCount + ' 段预置素材，本地导入 ' + localCount + ' 段（保存在当前浏览器 IndexedDB）。')
  );

  const fileInput = el('input');
  fileInput.type = 'file';
  fileInput.multiple = true;
  fileInput.accept = 'video/*';
  fileInput.hidden = true;
  fileInput.onchange = () => importMediaFiles(fileInput.files);

  const importBtn = el('button', 'btn-primary');
  importBtn.type = 'button';
  importBtn.disabled = !playbackOwner;
  importBtn.innerHTML = icon('upload') + '<span>导入视频</span>';
  importBtn.onclick = () => fileInput.click();
  header.append(titleWrap, importBtn, fileInput);

  const dropzone = el('div', 'dropzone');
  const dzMain = el('div', 'dropzone-main');
  const dzIcon = el('span', 'dropzone-icon');
  dzIcon.innerHTML = icon('upload');
  const dzInfo = el('div', 'dropzone-info');
  dzInfo.append(el('strong', '', '拖拽视频文件到这里导入'), el('p', '', '支持 9:16 竖屏 MP4 / WebM / MOV，导入后可在互动规则中绑定。'));
  dzMain.append(dzIcon, dzInfo);
  const dzBtn = el('button', 'btn-secondary', '选择文件');
  dzBtn.type = 'button';
  dzBtn.disabled = !playbackOwner;
  dzBtn.onclick = () => fileInput.click();
  dropzone.append(dzMain, dzBtn);

  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    if (e.dataTransfer?.files?.length) importMediaFiles(e.dataTransfer.files);
  });

  const toolbar = el('div', 'media-toolbar');
  const filterGroup = el('div', 'segmented media-filters');
  filterGroup.setAttribute('role', 'group');
  filterGroup.setAttribute('aria-label', '筛选素材');
  const filterDefs = [
    ['all', '全部 ' + clips.size],
    ['builtin', '内置 ' + builtinCount],
    ['local', '本地导入 ' + localCount],
    ['unused', '未绑定 ' + unusedCount]
  ];
  for (const [key, label] of filterDefs) {
    const btn = el('button', mediaFilter === key ? 'active' : '', label);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(mediaFilter === key));
    btn.onclick = () => { mediaFilter = key; media(); };
    filterGroup.append(btn);
  }
  const searchWrap = el('div', 'media-search');
  const searchIcon = el('span', 'media-search-icon');
  searchIcon.innerHTML = icon('search');
  const searchInput = el('input');
  searchInput.type = 'search';
  searchInput.placeholder = '搜索素材名称或台词…';
  searchInput.setAttribute('aria-label', '搜索素材');
  searchInput.value = mediaQuery;
  searchInput.oninput = () => {
    mediaQuery = searchInput.value;
    const pos = searchInput.selectionStart;
    media();
    const nextInput = $('media').querySelector('.media-search input');
    if (nextInput) {
      nextInput.focus();
      if (pos != null) nextInput.setSelectionRange(pos, pos);
    }
  };
  searchWrap.append(searchIcon, searchInput);
  toolbar.append(filterGroup, searchWrap);

  const grid = el('div', 'media-grid');
  const q = mediaQuery.trim().toLowerCase();
  let shown = 0;
  for (const [name, c] of clips) {
    const meta = clipMeta.get(name) || { builtin: true, duration: null };
    const refs = getClipRefs(name);
    const lineText = config.lines[name] || '';
    if (mediaFilter === 'builtin' && !meta.builtin) continue;
    if (mediaFilter === 'local' && meta.builtin) continue;
    if (mediaFilter === 'unused' && refs.length) continue;
    if (q && !name.toLowerCase().includes(q) && !lineText.toLowerCase().includes(q)) continue;
    shown++;

    const card = el('article', 'media-card');

    const thumbBtn = el('button', 'media-thumb-btn');
    thumbBtn.type = 'button';
    thumbBtn.setAttribute('aria-label', '预览播放 ' + name);
    thumbBtn.onclick = () => openMediaPreview(name);

    const mediaEl = makeThumb(name);

    const srcTag = el('span', 'media-source-tag' + (meta.builtin ? '' : ' is-local'), meta.builtin ? '内置' : '本地导入');
    const durTag = el('span', 'media-duration-tag', meta.duration ? formatTime(meta.duration) : '--:--');

    if (meta.duration == null) {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.muted = true;
      probe.src = c.url;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration)) {
          meta.duration = probe.duration;
          durTag.textContent = formatTime(probe.duration);
        }
        probe.removeAttribute('src');
      };
    }

    const playOverlay = el('span', 'media-play-overlay');
    const playCircle = el('span', 'media-play-circle');
    playCircle.innerHTML = icon('play');
    playOverlay.append(playCircle);

    thumbBtn.append(mediaEl, srcTag, durTag, playOverlay);

    const body = el('div', 'media-card-body');
    const titleRow = el('div', 'media-card-title');
    const titleEl = el('strong', '', name);
    titleEl.title = name;
    titleRow.append(titleEl);

    const refBox = el('div', 'ref-pills');
    if (refs.length) {
      refs.forEach(r => refBox.append(el('span', 'ref-pill', r)));
    } else {
      refBox.append(el('span', 'ref-pill is-unused', '未绑定规则'));
    }

    const scriptPreview = el('p', 'media-script-preview' + (lineText ? '' : ' is-empty'), lineText ? '“' + lineText + '”' : '未填写台词 · 预览时可编辑');
    if (lineText) scriptPreview.title = lineText;

    const foot = el('div', 'media-card-foot');
    const previewLink = el('button', 'text-btn', '预览 / 台词');
    previewLink.type = 'button';
    previewLink.onclick = () => openMediaPreview(name);
    foot.append(previewLink);

    if (!meta.builtin) {
      const saveBtn = el('button', 'text-btn', '下载');
      saveBtn.type = 'button';
      saveBtn.onclick = () => {
        const suffix = meta.fileName?.match(/\.[^.]+$/)?.[0] || '.mp4';
        downloadLocal(c.url, name + suffix);
      };
      foot.append(saveBtn);
      const delBtn = el('button', 'text-btn danger', '删除');
      delBtn.type = 'button';
      delBtn.disabled = !playbackOwner;
      delBtn.onclick = () => deleteLocalClip(name);
      foot.append(delBtn);
    } else {
      foot.append(el('span', 'section-tip', '预置素材'));
    }

    body.append(titleRow, refBox, scriptPreview, foot);
    card.append(thumbBtn, body);
    grid.append(card);
  }

  if (!shown) {
    grid.append(el('p', 'media-empty-state', '没有匹配的素材，试试切换筛选条件或清空搜索关键词。'));
  }

  box.replaceChildren(header, dropzone, toolbar, grid);
}

/* ---------- Navigation Switching ---------- */
function switchTab(tab) {
  document.querySelectorAll('[data-tab]').forEach(btn => {
    const activeTab = btn.dataset.tab === tab;
    btn.classList.toggle('active', activeTab);
    if (activeTab) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  for (const key of ['studio', 'rules', 'media', 'interaction']) {
    $(key).hidden = key !== tab;
  }
  window.scrollTo(0, 0);
  if (tab === 'rules') rules();
  if (tab === 'media') media();
  if (tab === 'interaction') window.dispatchEvent(new Event('studio-interaction-visible'));
}

document.querySelectorAll('[data-tab]').forEach(b => {
  b.onclick = () => switchTab(b.dataset.tab);
});
$('goto-rules').onclick = () => switchTab('rules');

/* ---------- Playback Ownership ---------- */
const mediaReady = loadDB().catch(() => {});
const controls = ['play', 'next-clip', 'sound', 'record', 'open-output', 'sim-gift-send'];
const takePlaybackButton = $('take-playback');
const handoffNote = $('playback-handoff-note');
let showObserver = false;

function renderPlaybackOwner() {
  for (const id of controls) $(id).disabled = !playbackOwner;
  $('playback-handoff').hidden = playbackOwner || !showObserver;
  playbackUI();
  if (!$('rules').hidden) rules();
  if (!$('media').hidden) media();
  window.dispatchEvent(new Event('studio-owner'));
}

function becomePlaybackOwner() {
  try {
    const saved = JSON.parse(localStorage.getItem('studio.rules.v1'));
    config = (saved && ruleConfig({ ...defaultConfig, gift:'', ...saved })) || structuredClone(defaultConfig);
  } catch {}
  if (!config.idle.some(name => clips.has(name))) {
    config.idle = defaultConfig.idle.length ? [...defaultConfig.idle] : [...clips.keys()].slice(0, 1);
  }
  playbackOwner = true;
  paused = false;
  failed.clear();
  updateNavCounts();
  syncSimulatorMeta();
  presets();
  next();
  renderPlaybackOwner();
  log('工作台已就绪', '进入待机轮播，可通过模拟器或快捷键 1/2/3/4 测试互动。', 'screen');
}

function stopOwningPlayback() {
  if (!playbackOwner) return;
  playbackOwner = false;
  ++seq;
  video.pause();
  window.dispatchEvent(new Event('studio-owner-released'));
  liveArmedSession = null;
  removeQueued(() => true, 'session_cleared');
  playbackResult(activeJob, 'skipped');
  active = '';
  activeJob = null;
  response = false;
  video.removeAttribute('src');
  video.load();
  if (outputWindow && !outputWindow.closed) outputWindow.close();
  updateProgress();
  renderPlaybackOwner();
}

for (const id of controls) $(id).disabled = true;
mediaReady.then(() => {
  updateNavCounts();
  syncSimulatorMeta();
  presets();
});

if (location.protocol === 'file:') {
  mediaReady.then(becomePlaybackOwner);
} else if (navigator.locks && typeof BroadcastChannel === 'function') {
  startPlaybackOwnership();
} else {
  toast('请在桌面 Chrome 中打开工作台以启动播放', 'warn');
}

function startPlaybackOwnership() {
  const channel = new BroadcastChannel('livestudio-playback-handoff');
  const note = handoffNote.textContent;
  let lockRequest = null;
  let releaseLock = null;
  let pauseAttemptsUntil = 0;
  let refreshMedia = false;
  let leaving = false;

  function acquire(takeover = false) {
    if (leaving || playbackOwner || lockRequest) return;
    const timeout = takeover ? new AbortController() : null;
    const timer = timeout && setTimeout(() => timeout.abort(), 4000);
    const options = takeover ? { signal: timeout.signal } : { ifAvailable: true };
    lockRequest = navigator.locks.request('livestudio-playback', options, async lock => {
      if (!lock) {
        refreshMedia = true;
        if (!showObserver) {
          showObserver = true;
          renderPlaybackOwner();
        }
        return;
      }
      clearTimeout(timer);
      await mediaReady;
      if (refreshMedia && db) await refreshImportedClips().catch(() => {});
      if (leaving) return;
      const release = new Promise(resolve => { releaseLock = resolve; });
      becomePlaybackOwner();
      await release;
      releaseLock = null;
    }).catch(error => {
      if (leaving) return;
      const message = error.name === 'AbortError' ? '原标签未响应。请刷新或关闭原工作台，再试一次。' : '无法取得播放主控，请刷新页面后重试。';
      showObserver = true;
      renderPlaybackOwner();
      handoffNote.textContent = message;
    }).finally(() => {
      clearTimeout(timer);
      lockRequest = null;
      takePlaybackButton.disabled = false;
      takePlaybackButton.textContent = '在此播放';
    });

    if (takeover) {
      handoffNote.textContent = note;
      takePlaybackButton.disabled = true;
      takePlaybackButton.textContent = '正在接管…';
      channel.postMessage('request-playback');
    }
  }

  channel.onmessage = event => {
    if (event.data !== 'request-playback') return;
    pauseAttemptsUntil = Date.now() + 5000;
    if (!playbackOwner) return;
    refreshMedia = true;
    stopOwningPlayback();
    releaseLock?.();
  };

  function checkOwnership() {
    if (document.hidden || Date.now() < pauseAttemptsUntil) return;
    acquire();
  }

  takePlaybackButton.onclick = () => acquire(true);
  const interval = setInterval(checkOwnership, 1800);
  document.addEventListener('visibilitychange', checkOwnership);
  window.addEventListener('pagehide', () => {
    leaving = true;
    clearInterval(interval);
    document.removeEventListener('visibilitychange', checkOwnership);
    channel.close();
    stopOwningPlayback();
    releaseLock?.();
  }, { once: true });
  checkOwnership();
}

window.addEventListener('pageshow', event => {
  if (event.persisted && location.protocol === 'http:') location.reload();
});
