"use strict";

(() => {
  const bindingKey = 'studio.live.binding.v1';
  const isLocal = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const states = { idle: '空闲', watching: '等待开播', connecting: '连接中', ready: '已连接', reconnecting: '重连中', unavailable: '暂不可用' };
  const types = { chat: '弹幕', join: '进场', follow: '关注', like: '点赞', gift: '礼物', share:'分享', diagnostic: '诊断' };
  const sources = { douyinLive: '抖音', simulator: '模拟', replay: '回放' };
  const results = {
    matched:'语义命中',fansclub:'粉丝团消息', emoji:'表情互动', model_key:'尚未配置密钥', model_error:'模型请求失败', model_busy:'模型繁忙', model_timeout:'模型超时', pending:'语义判断中',
    observe: '只观察', queued: '已入队', playing: '播放中', finished: '已播完', no_match: '未命中规则',
    media_error: '素材不可用', expired: '事件过期', session_cleared: '会话已结束或关闭插播', rate_limited: '互动冷却中',
    queue_full: '待播队列已满', paused: '工作台已暂停', skipped: '已移除或跳过', observer: '仅观察标签',
    observation_only: '此类型只记录', join_disabled: '进场插播未启用', duplicate: '重复事件',
    invalid_event: '无效事件', unknown_join_action: '未识别的进场动作', unknown_social_action: '未识别的社交动作',
    simulated_status: '模拟连接状态', video_disabled: '规则关闭切片'
  };
  const list = $('live-events');
  const rows = [];
  let binding;
  let candidate;
  let resolving = false;
  let stream;
  let online = false;
  let readySnapshot = false;
  let autoAttempted = false;
  let instanceId;
  let armedAt = 0;
  let status = { state: 'idle' };
  let pendingRender = false;
  const voice = new GiftVoice();
  let voiceSettings, voiceOpening, voiceRevision = 0;
  let rocketPreview;
  let simulationRevision = 0, pendingAudio = 0;
  let voiceOwner = playbackOwner;

  function closeVoice(message = '') {
    stopSimulatedSpeech();
    stopRocketPreview();
    voiceRevision++;
    voiceOpening = null;
    voice.disable();
    report('voice-state', message);
  }

  function displayVoice(settings) {
    voiceSettings = settings;
    voice.configure(settings);
    $('voice-provider').replaceChildren(...settings.providers.map(p => new Option(p.label, p.id)));
    $('voice-provider').value = settings.provider;
    $('voice-speaker').value = settings.speaker;
    $('voice-gifts').value = settings.bigGifts.join('，');
    $('voice-volume').value = settings.volume;
    $('voice-duck').value = settings.duck;
    $('voice-key').value = '';
    $('voice-key').disabled = !settings.providers.find(p => p.id === settings.provider)?.requiresKey;
    $('voice-key').placeholder = settings.hasKey ? '留空保留已保存的密钥' : '填写语音 API Key';
    const disclosure = $('voice-config-disclosure');
    if (disclosure && !settings.configured) disclosure.open = true;
    report('voice-config-state', settings.configured ? '场控设置已保存。' : '请填写语音服务商的 API Key。', settings.configured ? 'success' : 'warn');
    renderControls();
  }

  function loadVoiceSettings() {
    return api('/voice').then(displayVoice).catch(error => report('voice-config-state', error.message, 'error'));
  }

  function readBinding() {
    try {
      const saved = JSON.parse(localStorage.getItem(bindingKey));
      if (saved?.v === 1 && typeof saved.lookupId === 'string') return saved;
    } catch {}
    return null;
  }
  binding = readBinding();
  $('live-auto').checked = binding?.autoWatch ?? true;

  async function api(path, payload) {
    const response = await fetch('/api/v1' + path, payload === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message || '本机服务暂不可用');
    return body;
  }

  function report(id, message, tone = '') {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    if (id === 'live-error') return;
    const activeTone = message ? tone : '';
    node.classList.toggle('is-error', activeTone === 'error');
    node.classList.toggle('is-success', activeTone === 'success');
    node.classList.toggle('is-warn', activeTone === 'warn');
  }

  function time(value, precise = false) {
    if (!value) return '—';
    const date = new Date(value);
    if (!Number.isFinite(+date)) return '—';
    const base = date.toLocaleTimeString('zh-CN', { hour12: false });
    return precise ? base + '.' + String(date.getMilliseconds()).padStart(3, '0') : base;
  }

  function setStatus(next) {
    if (next.state !== 'ready' || next.sessionId !== status.sessionId) {
      if (voice.session || voiceOpening || !online || next.sessionId !== status.sessionId) closeVoice();
      likeCount=0;giftGroups.clear();
      armLive(null);
      armedAt = 0;
    }
    status = next;
    renderControls();
  }

  function renderControls() {
    const canConnect = playbackOwner && online;
    const armed = Boolean(liveArmedSession);
    const envPill = $('env-pill');
    if (envPill) envPill.dataset.status = !isLocal ? 'offline' : online ? 'online' : 'disconnected';
    $('live-env-label').textContent = isLocal ? (online ? '本机服务在线' : '本机服务未连接') : '本地离线';
    $('live-owner-note').textContent = !isLocal ? '文件模式支持模拟与迁移。启动本机服务后可连接抖音。' :
      playbackOwner ? '此标签负责播放与竖屏输出' : '此标签可观察和识别主播。要绑定或连接，请在工作台点击「在此播放」。';
    $('live-mode').textContent = armed ? '自动插播已启用' : voice.session ? '语音场控已启用' : '只观察';
    $('live-mode').classList.toggle('is-armed', armed || Boolean(voice.session));
    $('live-state').textContent = states[status.state] || states.idle;
    $('live-state').dataset.state = status.state;
    $('live-room-id').textContent = status.roomId || (status.state === 'ready' ? '待确认' : '—');
    const info=status.state==='ready' && status.roomInfo || {};
    $('live-room-info').textContent=[info.online!=null && '在线 '+info.online,info.summary,info.rankEntries!=null && '榜单 '+info.rankEntries+' 条',info.control].filter(Boolean).join(' · ') || '—';
    $('live-last-event').textContent = time(status.lastEventAt);
    $('live-error').textContent = status.lastError || '';
    const link = $('live-room-link');
    link.hidden = !status.liveUrl;
    $('live-room-empty').hidden = Boolean(status.liveUrl);
    if (status.liveUrl) {
      link.href = status.liveUrl;
      link.textContent = status.liveUrl;
    }
    $('live-resolve').disabled = !online || resolving;
    $('live-resolve').textContent = resolving ? '识别中…' : '识别';
    $('live-resolve').title = online ? '' : '启动 LiveStudio 本机服务后可识别主播';
    $('live-watch').disabled = !canConnect || !binding;
    $('live-stop').disabled = !canConnect || status.state === 'idle';
    $('live-auto').disabled = !playbackOwner;
    $('live-arm').disabled = !canConnect || status.state !== 'ready';
    $('live-arm').textContent = armed ? '关闭自动插播' : '启用自动插播';
    const voiceOn = Boolean(voice.session || voiceOpening);
    $('voice-arm').textContent = voiceOn ? '关闭语音场控' : '启用语音场控';
    $('voice-arm').setAttribute('aria-pressed', String(voiceOn));
    $('voice-arm').disabled = !canConnect || status.state !== 'ready' || !voiceSettings?.configured;
    $('voice-arm').title = voiceSettings?.configured ? '独立于视频自动插播' : '请先完成画外场控的模型设置';
    $('voice-provider').disabled = $('voice-save').disabled = !canConnect || !voiceSettings;
    for (const id of ['voice-preview-rocket', 'voice-preview-inline']) {
      const btn = $(id);
      if (!btn) continue;
      btn.disabled = !playbackOwner;
      btn.textContent = rocketPreview ? '停止试音' : '大火箭试音';
      btn.setAttribute('aria-pressed', String(Boolean(rocketPreview)));
    }
    $('live-join').disabled = !playbackOwner;
    $('live-binding').textContent = binding ? '已绑定 ' + binding.anchorName + ' · ' + binding.lookupId : '尚未绑定主播';
    $('live-candidate').hidden = !candidate;
    $('live-candidate-name').textContent = candidate?.anchorName || candidate?.lookupId || '';
    $('live-save').disabled = !canConnect || candidate?.state !== 'verified';
    $('live-manual').disabled = !canConnect || !candidate?.lookupId;
    scheduleRender();
  }

  function saveBinding(value) {
    binding = value;
    try {
      localStorage.setItem(bindingKey, JSON.stringify(value));
    } catch {
      report('live-feedback', 'Chrome 未允许保存设置，本次打开期间仍可使用绑定。', 'warn');
    }
    renderControls();
  }

  async function connect(lookupId, mode) {
    try {
      await api('/live/connect', { mode, lookupId });
      return true;
    } catch (error) {
      report('live-feedback', error.message, 'error');
      return false;
    }
  }

  function autoWatch() {
    if (!playbackOwner || !readySnapshot || autoAttempted) return;
    autoAttempted = true;
    if (binding?.autoWatch && status.state === 'idle') {
      connect(binding.lookupId, 'watch').then(connected => {
        if (!connected) autoAttempted = false;
      });
    }
  }

  function eventKey(event, notice = false) {
    if (notice) return 'notice-' + event.sequence;
    return String(event.sessionId || '') + ':' + event.eventId;
  }

  function addRow(event, match, outcome, notice = false) {
    const key = eventKey(event, notice);
    if (rows.some(row => row.key === key)) return null;
    const row = { key, event, match, outcome, notice, steps: [] };
    rows.unshift(row);
    if (rows.length > 200) rows.pop();
    scheduleRender();
    return row;
  }

  function candidates() {
    return config.comments.map((rule,index)=>({rule,id:'r'+index,description:JSON.stringify({
      intent:rule.intent || rule.words, keywords:rule.words,
      replies:[...(rule.actions?.video === false ? [] : poolFor(rule.clip,rule.extra).filter(n=>clips.has(n)).map(n=>config.lines[n] || n)),
        ...(rule.actions?.voice && rule.actions.text ? [rule.actions.text] : [])]
    })})).filter(c=>c.rule.actions?.voice || (c.rule.actions?.video !== false && poolFor(c.rule.clip,c.rule.extra).some(n=>clips.has(n))));
  }
  async function decide(text,record,test=false) {
    const choices=candidates();
    const result=await api('/decide',{text,record,test,rules:choices.map(({id,description})=>({id,description}))});
    const selected=choices.find(c=>c.id===result.id);
    const current=selected && candidates().find(c=>c.rule===selected.rule && c.description===selected.description);
    return {result,match:current && matchInteraction('chat',text,current.rule)};
  }
  function modelMessage(result) {
    return [results[result.outcome] || result.outcome,result.http,
      result.confidence != null && '置信度 '+result.confidence,result.ms != null && result.ms+' ms'].filter(Boolean).join(' · ');
  }
  async function modelAction(fn) {
    try {await fn();} catch(e){report('jev-status',e.message,'error');}
  }
  function displayModel(c) {
    $('model-protocol').value=c.protocol; $('model-endpoint').value=c.endpoint;
    $('jev-enabled').checked=c.enabled; $('jev-model').value=c.model; $('jev-threshold').value=c.threshold;
    $('jev-timeout').value=c.timeout; $('jev-key').value='';
    report('jev-status',c.hasKey?'密钥已保存':'尚未配置密钥',c.hasKey?'success':'warn');
  }
  $('model-protocol').onchange=()=>{
    const decisions=$('model-protocol').value==='decisions';
    $('model-endpoint').value=decisions?'https://api.b.ai/v1/decisions':'';
    $('model-endpoint').placeholder='https://服务商域名/v1/chat/completions';
    $('jev-model').value=decisions?'jev-1.13.0':'';
    $('jev-key').value='';
    report('jev-status','切换供应商后请填写对应的模型 ID 和密钥','warn');
  };
  if(isLocal) modelAction(async()=>displayModel(await api('/model')));
  if (!isLocal) report('voice-config-state', '启动本机服务后可配置语音场控。');
  $('voice-provider').onchange = () => {
    const next = voiceSettings.providers.find(p => p.id === $('voice-provider').value);
    const saved = next.id === voiceSettings.provider;
    $('voice-speaker').value = saved ? voiceSettings.speaker : next.defaultSpeaker;
    $('voice-key').value = '';
    $('voice-key').placeholder = saved && voiceSettings.hasKey ? '留空保留已保存的密钥' : '填写此模型的 API Key';
    $('voice-key').disabled = !next.requiresKey;
  };
  $('voice-save').onclick = async () => {
    if (!playbackOwner || !voiceSettings) return;
    try {
      const provider = $('voice-provider').value;
      const settings = await api('/voice', { provider, speaker: $('voice-speaker').value.trim(),
        bigGifts: $('voice-gifts').value.split(/[,，、\n]/).map(v => v.trim()).filter(Boolean),
        volume: $('voice-volume').valueAsNumber, duck: $('voice-duck').valueAsNumber,
        key: $('voice-key').value || undefined });
      if (provider !== voiceSettings.provider || !settings.configured) closeVoice();
      displayVoice(settings);
    } catch (error) { report('voice-config-state', error.message, 'error'); }
  };
  function voiceMixer() {
    const mixer = studioSound.mixer();
    mixer.context.onstatechange = () => {
      if ((voice.session || rocketPreview || voice.active?.simulated) && mixer.context.state !== 'running') {
        closeVoice('音频输出已暂停');
        renderControls();
      }
    };
    return mixer;
  }

  function stopRocketPreview(message = '试音已停止', tone = '') {
    if (!rocketPreview) return;
    rocketPreview = null;
    if (voice.active?.preview) voice.finish(voice.active, message);
    report('voice-preview-state', message, tone);
    renderControls();
  }

  $('voice-preview-rocket').onclick = async () => {
    if (rocketPreview) return stopRocketPreview();
    if (!playbackOwner) return;
    const feedback = (message, tone = '') => report('voice-preview-state', message, tone);
    if (!online) return feedback('请启动并连接本机工作台服务后试音。', 'warn');
    if (!voiceSettings?.configured) return feedback('请先在「画外场控」填写 API Key 和音色，保存场控设置后再试音。', 'warn');
    const trial = { at: Date.now() };
    rocketPreview = trial;
    renderControls();
    feedback('正在准备音频输出…');
    const timer = setTimeout(() => {
      if (rocketPreview === trial) stopRocketPreview('已错过合成时限', 'error');
    }, 1000);
    try {
      await studioSound.resume();
      clearTimeout(timer);
      if (rocketPreview !== trial) return;
      await voice.previewRocket(voiceMixer(), voiceSettings, trial.at, message => {
        if (rocketPreview !== trial) return;
        feedback('建材一哥送大火箭 · ' + message);
        if (!voice.active?.preview) {
          rocketPreview = null;
          renderControls();
        }
      });
    } catch {
      if (rocketPreview === trial) stopRocketPreview('音频输出不可用，请重试', 'error');
    } finally {
      clearTimeout(timer);
    }
  };
  if ($('voice-preview-inline')) $('voice-preview-inline').onclick = () => $('voice-preview-rocket').click();

  $('voice-arm').onclick = async () => {
    if (voice.session || voiceOpening) { closeVoice('语音场控已关闭'); renderControls(); return; }
    if (!playbackOwner || !online || status.state !== 'ready' || !voiceSettings?.configured) return;
    const revision = ++voiceRevision;
    voiceOpening = status.sessionId;
    renderControls();
    try {
      await studioSound.resume();
      if (revision !== voiceRevision) return;
      voice.enable(voiceOpening, voiceMixer(), voiceSettings);
      report('voice-state', '场控已启用，按互动规则独立播报。', 'success');
    } catch { if (revision === voiceRevision) { closeVoice(); report('voice-state', '音频输出不可用，请重试', 'error'); } }
    finally { if (revision === voiceRevision) voiceOpening = null; renderControls(); }
  };
  if(!isLocal) {
    for(const id of ['jev-save','jev-test','jev-ping','miss-refresh']) $(id).disabled=true;
    report('jev-status','启动本机工作台服务后可配置语义匹配');
  }
  $('jev-save').onclick=()=>modelAction(async()=>displayModel(await api('/model',{
    enabled:$('jev-enabled').checked,protocol:$('model-protocol').value,endpoint:$('model-endpoint').value.trim(),model:$('jev-model').value,threshold:Number($('jev-threshold').value),
    timeout:Number($('jev-timeout').value),key:$('jev-key').value || undefined
  })));
  $('jev-test').onclick=()=>modelAction(async()=>{
    const text=$('jev-text').value.trim(); if(!text) return report('jev-status','请输入弹幕','warn');
    const local=matchInteraction('chat',text); if(local.rule) return report('jev-status','关键词命中 · '+(local.clipName || '场控播报'),'success');
    const {result,match}=await decide(text,false,true);
    report('jev-status',[modelMessage(result),match?.clipName].filter(Boolean).join(' · '),match?'success':result.outcome==='model_error'?'error':'');
  });
  $('jev-ping').onclick=()=>modelAction(async()=>{
    const result=await api('/decide',{test:true,text:'你好',rules:[{id:'r0',description:'问候'}]});
    report('jev-status',result.ms!=null?'已连接 · '+result.ms+' ms':modelMessage(result),result.ms!=null?'success':'warn');
  });
  $('miss-refresh').onclick=()=>modelAction(async()=>{
    const list=$('miss-list'); list.replaceChildren();
    for(const item of await api('/misses')){
      const line=el('div','miss-item');
      const head=el('div','miss-item-head');
      head.append(el('strong','',item.sample),el('span','section-tip',item.hits+' 次 · '+time(item.last)));
      const actions=el('div','miss-item-actions');
      const select=el('select'); select.add(new Option('新建规则','new'));
      for(const [i,r] of config.comments.entries()) select.add(new Option(r.intent || r.words || '未命名规则',i));
      const add=el('button','btn-secondary btn-sm','加入规则'), hide=el('button','text-btn danger','忽略');
      add.type = hide.type = 'button';
      async function dismiss(){await api('/misses/hide',{term:item.term});line.remove();}
      add.onclick=()=>modelAction(async()=>{
        if(!playbackOwner) return report('jev-status','请在主控工作台编辑');
        const r=config.comments[select.value];
        if(r) r.words=[...new Set([...words(r.words),item.sample])].join('，');
        else config.comments.push({words:item.sample,clip:'',intent:item.sample});
        save();presets();rules(); await dismiss();
      });
      hide.onclick=()=>modelAction(dismiss);
      actions.append(select,add,hide);
      line.append(head,actions); list.append(line);
    }
    if(!list.children.length) list.append(el('p','section-tip','暂无待补充问法'));
  });
  let likeCount=0;
  const giftGroups=new Set();
  async function ingest(event, frame, historical = false) {
    if (frame === 'diagnostic') {
      addRow(event, {}, event.reason, true);
      return;
    }
    let match = matchInteraction(event.type, event.data?.text || '',undefined,event.data?.giftId,event.data?.name);
    const row = addRow(event, match, interactionExpiry(event) <= Date.now() ? 'expired' : !match.actions.video ? 'video_disabled' : match.clipName ? 'observe' : 'no_match');
    if (!row || historical || frame !== 'interaction') return;
    status.lastEventAt = event.receivedAt;
    $('live-last-event').textContent = time(event.receivedAt);
    if(!playbackOwner || status.sessionId !== event.sessionId || interactionExpiry(event)<=Date.now()) return;
    if(event.type==='chat' && !match.rule){
      row.outcome='pending';
      try {
        const decision=await decide(event.data.text,true);
        row.model=modelMessage(decision.result);
        match=decision.match;
        row.outcome=match?'observe':decision.result.outcome==='matched'?'no_match':decision.result.outcome;
        if(match) row.match=match;
      } catch {
        row.outcome = 'model_error';
        scheduleRender();
        return;
      }
      scheduleRender();
      if(!match) return;
    }
    if (!playbackOwner || status.state !== 'ready' || status.sessionId !== event.sessionId) return;
    if(event.type==='like' && (liveArmedSession || voice.session)){
      likeCount+=event.data.count || 1;
      if(likeCount<config.likeThreshold) {row.outcome='observation_only';return;}
      likeCount%=config.likeThreshold;
    }
    if (match.actions.voice) voice.accept(event, message => noteVoice(row,message), match.actions.text);
    if (!liveArmedSession || event.sessionId !== liveArmedSession || Date.parse(event.receivedAt) <= armedAt) return;
    if(event.type==='gift' && event.data.groupId && event.data.groupId!=='0'){
      const id=JSON.stringify([event.actor?.id,event.data.giftId,event.data.groupId]);
      if(giftGroups.has(id)) {row.outcome='duplicate';return;}
      giftGroups.add(id); if(giftGroups.size>2048) giftGroups.delete(giftGroups.values().next().value);
    }
    if (event.type === 'join' && !$('live-join').checked) row.outcome = 'join_disabled';
    else row.outcome = enqueueInteraction(event, 'live', match);
    scheduleRender();
  }

  function scheduleRender() {
    if (pendingRender || $('interaction').hidden) return;
    pendingRender = true;
    setTimeout(() => {
      pendingRender = false;
      if (!$('interaction').hidden) renderRows();
    }, 60);
  }

  function renderRows() {
    const source = $('live-filter-source').value;
    const type = $('live-filter-type').value;
    const result = $('live-filter-result').value;
    const visible = rows.filter(row => (!source || row.event.source === source) &&
      (!type || (row.notice ? type === 'diagnostic' : row.event.type === type)) &&
      (!result || row.outcome === result ||
        (result === 'blocked' && !['observe', 'queued', 'playing', 'finished'].includes(row.outcome))));
    $('live-event-count').textContent = visible.length + ' / ' + rows.length + ' 条';
    const open = new Set([...list.querySelectorAll('details[open]')].map(item => item.dataset.key));
    const content = visible.map(row => {
      const { event } = row;
      const item = el('details', 'live-event-row');
      item.dataset.key = row.key;
      item.dataset.result = row.outcome;
      item.open = open.has(row.key);
      const head = el('summary');
      const message = event.data?.text || event.actor?.name || states[event.state] || results[event.reason] || '—';
      head.append(el('time', '', time(event.receivedAt)), el('span', 'live-event-source', sources[event.source] || '调试'),
        el('span', 'live-event-type', row.notice ? '诊断' : types[event.type]),
        el('span', 'live-event-message', message), el('strong', 'live-event-result', results[row.outcome] || row.outcome));
      const detail = el('div', 'live-event-detail');
      detail.append(el('p', '', '规则 ' + (types[row.match.rule] || row.match.rule || '—')),
        el('p', '', '素材 ' + (row.match.clipName || '—')));
      if(event.type==='gift') detail.append(el('p','', '礼物 '+(event.data.name || '')+' · ID '+(event.data.giftId || '未知')));
      if (row.voiceSteps) {
        head.lastElementChild.textContent = '切片：' + (results[row.outcome] || row.outcome) + ' · 场控：' + row.voiceSteps.at(-1).message;
        for (const step of row.voiceSteps) detail.append(el('p', '', time(step.at, true) + ' 场控 · ' + step.message));
      }
      if(row.model) detail.append(el('p','',row.model));
      if (event.receivedAt) detail.append(el('p', '', '收到 ' + time(event.receivedAt, true)));
      for (const step of row.steps) detail.append(el('p', '', time(step.at, true) + ' ' + results[step.result]));
      if (!row.notice && event.source !== 'douyinLive' && !event.eventId?.startsWith('manual-') && row.match.clipName &&
          row.outcome === 'observe' && playbackOwner && !liveArmedSession) {
        const trial = el('button', 'btn-secondary', '本地试播');
        trial.type = 'button';
        trial.onclick = () => {
          if (liveArmedSession || !playbackOwner) return;
          row.outcome = enqueueInteraction(event, 'debug', matchInteraction(event.type, event.data?.text || '', undefined, event.data?.giftId,event.data?.name));
          scheduleRender();
        };
        detail.append(trial);
      }
      item.append(head, detail);
      return item;
    });
    list.replaceChildren(...(content.length ? content : [el('p', 'live-empty', '暂无匹配的事件。可从独立调试发送一条样本。')]));
  }

  window.addEventListener('studio-playback-result', ({ detail: { job, result, at } }) => {
    const row = rows.find(item => !item.notice && item.key === eventKey(job));
    if (!row) return;
    row.match.clipName=job.clipName;
    row.outcome = result;
    row.steps.push({ result, at });
    scheduleRender();
  });

  function noteVoice(row,message) {
    (row.voiceSteps ??= []).push({message, at:new Date().toISOString()});
    scheduleRender();
  }

  function simulationFeedback(message) {
    $('sim-voice-feedback').hidden = false;
    report('sim-voice-state',message);
    $('sim-voice-stop').hidden = !(pendingAudio || voice.active?.simulated || voice.waiting?.simulated);
  }
  function stopSimulatedSpeech() {
    const wasRunning = pendingAudio || voice.active?.simulated || voice.waiting?.simulated;
    simulationRevision++;
    pendingAudio = 0;
    voice.stopSimulation();
    if (wasRunning) simulationFeedback('模拟播报已停止');
  }
  $('sim-voice-stop').onclick = stopSimulatedSpeech;
  let latestSimulationRow;
  window.addEventListener('studio-simulator-result', async ({ detail: { event, match, outcome } }) => {
    const row = addRow(event, match, outcome);
    if (row && outcome === 'queued') row.steps.push({ result: 'queued', at: new Date().toISOString() });
    if (!row) return;
    latestSimulationRow = row;
    const feedback = message => {
      noteVoice(row,message);
      if (latestSimulationRow === row) simulationFeedback((event.data.name || types[event.type]) + ' · ' + message);
    };
    if (liveArmedSession) return feedback('实播自动插播中，仅记录模拟');
    if (outcome === 'observation_only') return feedback('未达到累计点赞数');
    if (!match.actions.voice) return feedback('规则关闭场控');
    if (!online || !voiceSettings?.configured) return feedback('请在本机「实时互动 → 画外场控」保存语音配置');
    const revision = simulationRevision;
    pendingAudio++;
    feedback('正在准备播报');
    let unlockTimer;
    try {
      await Promise.race([studioSound.resume(), new Promise((_, reject) => {
        unlockTimer = setTimeout(() => reject(Error('已错过合成时限')), 1000);
      })]);
      clearTimeout(unlockTimer);
      if (revision !== simulationRevision || !playbackOwner || liveArmedSession) return;
      const mixer = voiceMixer();
      await voice.simulate(event,mixer,voiceSettings,feedback,match.actions.text);
    } catch (err) {
      if (revision === simulationRevision) feedback(err.message === '已错过合成时限' ? err.message : '音频输出不可用');
    } finally {
      clearTimeout(unlockTimer);
      if (revision === simulationRevision) pendingAudio--;
      $('sim-voice-stop').hidden = !(pendingAudio || voice.active?.simulated || voice.waiting?.simulated);
    }
  });

  window.addEventListener('studio-interaction-visible', scheduleRender);
  window.addEventListener('studio-owner-released', () => closeVoice());
  window.addEventListener('pagehide', () => closeVoice());
  window.addEventListener('studio-owner', () => {
    if (!voiceOwner && playbackOwner && online) loadVoiceSettings();
    voiceOwner = playbackOwner;
    binding = readBinding() || binding;
    $('live-auto').checked = binding?.autoWatch ?? true;
    renderControls();
    autoWatch();
  });

  $('live-target-kind').onchange = () => {
    $('live-target').placeholder = $('live-target-kind').value === 'live_url' ? 'https://live.douyin.com/…' : '输入抖音号';
    candidate = null;
    renderControls();
  };
  $('live-target').oninput = () => {
    candidate = null;
    renderControls();
  };

  $('live-target-form').onsubmit = async event => {
    event.preventDefault();
    if (!online || resolving) return;
    const kind = $('live-target-kind').value;
    const value = $('live-target').value.trim();
    candidate = null;
    resolving = true;
    report('live-feedback', '');
    renderControls();
    try {
      const result = await api('/targets/resolve', { kind, value });
      if (kind !== $('live-target-kind').value || value !== $('live-target').value.trim()) return;
      if (result.state === 'verified' || kind === 'live_url') candidate = { ...result, kind, value };
      report('live-feedback', result.state === 'verified' ? '已识别主播，请核对昵称。' :
        '暂未确认主播。可以在开播后重试，或用完整链接临时连接。', result.state === 'verified' ? 'success' : 'warn');
    } catch (error) {
      if (kind !== $('live-target-kind').value || value !== $('live-target').value.trim()) return;
      if (kind === 'live_url' && /^https:\/\/live\.douyin\.com\/[A-Za-z0-9_-]{1,128}\/?(?:[?#].*)?$/.test(value)) {
        candidate = { state: 'unconfirmed', lookupId: new URL(value).pathname.split('/')[1], kind, value };
      }
      report('live-feedback', error.message, 'error');
    } finally {
      resolving = false;
      renderControls();
    }
  };

  $('live-save').onclick = () => {
    if (!candidate || candidate.state !== 'verified') return;
    const { kind, value, lookupId, anchorName } = candidate;
    saveBinding({ v: 1, kind, value, lookupId, anchorName, autoWatch: $('live-auto').checked });
    candidate = null;
    report('live-feedback', '已保存主播绑定', 'success');
    renderControls();
    if (binding.autoWatch) connect(binding.lookupId, 'watch');
  };
  $('live-manual').onclick = () => { if (candidate) connect(candidate.lookupId, 'manual'); };
  $('live-watch').onclick = () => { if (binding) connect(binding.lookupId, 'watch'); };
  $('live-auto').onchange = () => {
    if (!binding) return;
    saveBinding({ ...binding, autoWatch: $('live-auto').checked });
    if (binding.autoWatch && online && status.state === 'idle') connect(binding.lookupId, 'watch');
  };
  $('live-stop').onclick = async () => {
    closeVoice();
    renderControls();
    try { await api('/live/disconnect', {}); } catch (error) { report('live-feedback', error.message, 'error'); }
  };
  $('live-arm').onclick = () => {
    if (!playbackOwner || !online || status.state !== 'ready') return;
    if (!liveArmedSession) stopSimulatedSpeech();
    armedAt = liveArmedSession ? 0 : Date.now();
    armLive(liveArmedSession ? null : status.sessionId);
    renderControls();
  };
  $('live-join').onchange = () => {
    if ($('live-join').checked) return;
    removeQueued(job => job.source === 'live' && job.type === 'join', 'join_disabled');
    playbackUI();
  };

  for (const id of ['live-filter-source', 'live-filter-type', 'live-filter-result']) $(id).onchange = scheduleRender;
  $('live-debug-type').onchange = () => { $('live-debug-text').hidden = $('live-debug-type').value !== 'chat'; };

  function offlineDebug(payload) {
    const receivedAt = new Date().toISOString();
    const base = { source: payload.scenario ? 'replay' : 'simulator', actor: { name: '调试观众' }, receivedAt };
    const sample = (type, data, occurredAt) => ({
      ...base, type, data, occurredAt, eventId: crypto.randomUUID()
    });
    const sampleChat = occurredAt => sample('chat', { text: '刚下班' }, occurredAt);
    if (payload.scenario === 'disconnect') {
      for (const state of ['watching', 'ready', 'reconnecting', 'ready']) {
        ingest({ ...base, sequence: crypto.randomUUID(), state, reason: 'simulated_status' }, 'diagnostic');
      }
    } else if (payload.scenario === 'duplicate') {
      ingest(sampleChat(), 'debug.interaction');
      ingest({ ...base, sequence: crypto.randomUUID(), reason: 'duplicate' }, 'diagnostic');
    } else if (payload.scenario === 'burst') {
      for (let i = 0; i < 20; i++) ingest(sample('join'), 'debug.interaction');
    } else if (payload.scenario === 'late') {
      ingest(sampleChat(new Date(Date.now() - 60000).toISOString()), 'debug.interaction');
    } else {
      ingest(sample(payload.event.type, payload.event.data), 'debug.interaction');
    }
  }

  async function inject(payload) {
    report('live-debug-feedback', '');
    try {
      if (online) await api('/debug/inject', payload);
      else offlineDebug(payload);
      report('live-debug-feedback', '已写入事件时间线', 'success');
    } catch (error) {
      report('live-debug-feedback', error.message, 'error');
    }
  }

  $('live-debug-form').onsubmit = event => {
    event.preventDefault();
    const type = $('live-debug-type').value;
    const text = $('live-debug-text').value.trim();
    if (type === 'chat' && !text) return report('live-debug-feedback', '请输入测试弹幕', 'warn');
    inject({ event: { type, actor: { name: '调试观众' }, data: { text } } });
  };
  document.querySelectorAll('[data-live-scenario]').forEach(button => {
    button.onclick = () => inject({ scenario: button.dataset.liveScenario });
  });

  setInterval(() => {
    if ($('interaction').hidden) return;
    $('live-output-clip').textContent = active || '—';
    $('live-output-time').textContent = active ? video.currentTime.toFixed(2) + ' 秒' : '—';
    $('live-output-frame').textContent = !outputCanvas ? '未打开' :
      lastCanvasFrameAt ? time(lastCanvasFrameAt, true) + ' · ' + (Date.now() - lastCanvasFrameAt < 1200 ? '持续更新' : '暂无新帧') : '等待画面';
  }, 500);

  function openStream() {
    stream = new EventSource('/api/v1/events');
    let heartbeatTimer;
    const heartbeat = () => {
      clearTimeout(heartbeatTimer);
      heartbeatTimer = setTimeout(() => {
        stream.close();
        lost();
        openStream();
      }, 45000);
    };
    const lost = () => {
      online = false;
      readySnapshot = false;
      setStatus({ ...status, state: 'reconnecting', sessionId: null, lastError: '工作台与本机服务连接中断' });
    };
    stream.addEventListener('snapshot', ({ data }) => {
      const snapshot = JSON.parse(data);
      if (instanceId !== snapshot.instanceId) autoAttempted = false;
      instanceId = snapshot.instanceId;
      online = true;
      readySnapshot = true;
      setStatus(snapshot);
      loadVoiceSettings();
      for (const entry of snapshot.recent) ingest(entry.data, entry.event, true);
      heartbeat();
      autoWatch();
    });
    stream.addEventListener('live.status', ({ data }) => setStatus(JSON.parse(data)));
    for (const frame of ['interaction', 'debug.interaction', 'diagnostic']) {
      stream.addEventListener(frame, ({ data }) => ingest(JSON.parse(data), frame));
    }
    stream.addEventListener('heartbeat', heartbeat);
    stream.onerror = lost;
    window.addEventListener('pagehide', () => {
      clearTimeout(heartbeatTimer);
      stream.close();
    }, { once: true });
  }

  renderControls();
  if (isLocal) openStream();
})();
