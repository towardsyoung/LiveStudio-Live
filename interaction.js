"use strict";

(() => {
  const bindingKey = 'studio.live.binding.v1';
  const isLocal = location.protocol === 'http:' && location.hostname === '127.0.0.1';
  const states = { idle: '空闲', watching: '等待开播', connecting: '连接中', ready: '已连接', reconnecting: '重连中', unavailable: '暂不可用' };
  const types = { chat: '弹幕', join: '进场', follow: '关注', like: '点赞', gift: '礼物', diagnostic: '诊断' };
  const sources = { douyinLive: '抖音', simulator: '模拟', replay: '回放' };
  const results = {
    observe: '只观察', queued: '已入队', playing: '播放中', finished: '已播完', no_match: '未命中规则',
    media_error: '素材不可用', expired: '事件过期', session_cleared: '会话已结束或关闭插播', rate_limited: '进场限流',
    queue_full: '待播队列已满', paused: '工作台已暂停', skipped: '已移除或跳过', observer: '仅观察标签',
    observation_only: '此类型只记录', join_disabled: '进场插播未启用', duplicate: '重复事件',
    invalid_event: '无效事件', unknown_join_action: '未识别的进场动作', unknown_social_action: '未识别的社交动作',
    simulated_status: '模拟连接状态'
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

  function report(id, message) {
    $(id).textContent = message;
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
      armLive(null);
      armedAt = 0;
    }
    status = next;
    renderControls();
  }

  function renderControls() {
    const canConnect = playbackOwner && online;
    const armed = Boolean(liveArmedSession);
    $('live-env-label').textContent = isLocal ? (online ? '本机服务在线' : '本机服务未连接') : '本地离线';
    $('live-owner-note').textContent = !isLocal ? '文件模式支持模拟与迁移。启动本机服务后可连接抖音。' :
      playbackOwner ? '此标签负责播放与竖屏输出' : '此标签可观察和识别主播。要绑定或连接，请在工作台点击「在此播放」。';
    $('live-mode').textContent = armed ? '自动插播已启用' : '只观察';
    $('live-mode').classList.toggle('is-armed', armed);
    $('live-state').textContent = states[status.state] || states.idle;
    $('live-state').dataset.state = status.state;
    $('live-room-id').textContent = status.roomId || (status.state === 'ready' ? '待确认' : '—');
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
      report('live-feedback', 'Chrome 未允许保存设置，本次打开期间仍可使用绑定。');
    }
    renderControls();
  }

  async function connect(lookupId, mode) {
    try {
      await api('/live/connect', { mode, lookupId });
      return true;
    } catch (error) {
      report('live-feedback', error.message);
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

  function ingest(event, frame, historical = false) {
    if (frame === 'diagnostic') {
      addRow(event, {}, event.reason, true);
      return;
    }
    const match = matchInteraction(event.type, event.data?.text || '');
    const row = addRow(event, match, interactionExpiry(event) <= Date.now() ? 'expired' : match.clipName ? 'observe' : 'no_match');
    if (!row || historical || frame !== 'interaction') return;
    status.lastEventAt = event.receivedAt;
    $('live-last-event').textContent = time(event.receivedAt);
    if (!liveArmedSession || event.sessionId !== liveArmedSession || Date.parse(event.receivedAt) <= armedAt) return;
    if (event.type === 'like' || event.type === 'gift') row.outcome = 'observation_only';
    else if (event.type === 'join' && !$('live-join').checked) row.outcome = 'join_disabled';
    else row.outcome = enqueueInteraction(event, 'live', match);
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
      if (event.receivedAt) detail.append(el('p', '', '收到 ' + time(event.receivedAt, true)));
      for (const step of row.steps) detail.append(el('p', '', time(step.at, true) + ' ' + results[step.result]));
      if (!row.notice && event.source !== 'douyinLive' && !event.eventId?.startsWith('manual-') && row.match.clipName &&
          row.outcome === 'observe' && playbackOwner && !liveArmedSession) {
        const trial = el('button', 'btn-secondary', '本地试播');
        trial.type = 'button';
        trial.onclick = () => {
          if (liveArmedSession || !playbackOwner) return;
          row.outcome = enqueueInteraction(event, 'debug', matchInteraction(event.type, event.data?.text || ''));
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
    row.outcome = result;
    row.steps.push({ result, at });
    scheduleRender();
  });

  window.addEventListener('studio-simulator-result', ({ detail: { event, match, outcome } }) => {
    const row = addRow(event, match, outcome);
    if (row && outcome === 'queued') row.steps.push({ result: 'queued', at: new Date().toISOString() });
  });

  window.addEventListener('studio-interaction-visible', scheduleRender);
  window.addEventListener('studio-owner', () => {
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
        '暂未确认主播。可以在开播后重试，或用完整链接临时连接。');
    } catch (error) {
      if (kind !== $('live-target-kind').value || value !== $('live-target').value.trim()) return;
      if (kind === 'live_url' && /^https:\/\/live\.douyin\.com\/[A-Za-z0-9_-]{1,128}\/?(?:[?#].*)?$/.test(value)) {
        candidate = { state: 'unconfirmed', lookupId: new URL(value).pathname.split('/')[1], kind, value };
      }
      report('live-feedback', error.message);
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
    report('live-feedback', '已保存主播绑定');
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
    try { await api('/live/disconnect', {}); } catch (error) { report('live-feedback', error.message); }
  };
  $('live-arm').onclick = () => {
    if (!playbackOwner || !online || status.state !== 'ready') return;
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
      report('live-debug-feedback', '已写入事件时间线');
    } catch (error) {
      report('live-debug-feedback', error.message);
    }
  }

  $('live-debug-form').onsubmit = event => {
    event.preventDefault();
    const type = $('live-debug-type').value;
    const text = $('live-debug-text').value.trim();
    if (type === 'chat' && !text) return report('live-debug-feedback', '请输入测试弹幕');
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
