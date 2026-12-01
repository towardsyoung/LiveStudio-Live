import { randomUUID } from 'node:crypto';
import { normalizeEvent } from './events.mjs';
import { parseTarget } from './providers/douyin-live.mjs';

const empty = {
  state: 'idle', sessionId: null, lookupId: null, roomId: null, liveUrl: null,
  anchorName: null, lastEventAt: null, lastError: null
};
const offlineCodes = new Set(['ROOM_OFFLINE', 'ACCOUNT_OFFLINE_NO_ROOM', 'ROOM_ENDED', 'LIVE_ENDED', 'ROOM_LIVE_ENDED']);

export class Bridge {
  constructor(provider, { retryMs = 3000 } = {}) {
    this.provider = provider;
    this.retryMs = retryMs;
    this.instanceId = randomUUID();
    this.sequence = 0;
    this.status = { ...empty };
    this.recent = [];
    this.seen = new Map();
    this.clients = new Set();
  }

  emit(event, data) {
    if (event === 'diagnostic' && !data.receivedAt) data = { ...data, receivedAt: new Date().toISOString() };
    const entry = { event, data: { ...data, sequence: ++this.sequence } };
    if (['interaction', 'debug.interaction', 'diagnostic'].includes(event)) {
      this.recent.push(entry);
      if (this.recent.length > 200) this.recent.shift();
    }
    for (const send of this.clients) send(event, entry.data);
  }

  subscribe(send) {
    this.clients.add(send);
    send('snapshot', { ...this.status, instanceId: this.instanceId, sequence: this.sequence, recent: this.recent });
    return () => this.clients.delete(send);
  }

  update(changes) {
    this.status = { ...this.status, ...changes };
    this.emit('live.status', this.status);
  }

  async resolve(target) {
    const result = await this.provider.room(target.lookupId);
    if (!result?.anchor?.nickname) {
      const code = result?.status === 'not_found' || !result ? 'not_found' : 'unconfirmed';
      return { ...target, state: code, anchorName: null };
    }
    return { ...target, state: 'verified', anchorName: result.anchor.nickname };
  }

  connect(lookupId) {
    if (this.watcher?.lookupId === lookupId) return this.status;
    this.disconnect(false);
    const watcher = { lookupId, retryMs: this.retryMs, attempt: 0 };
    this.watcher = watcher;
    this.status = { ...empty, lookupId, liveUrl: parseTarget('douyin_handle', lookupId).liveUrl };
    this.open(watcher);
    return this.status;
  }

  open(watcher) {
    const attempt = ++watcher.attempt;
    const current = () => this.watcher === watcher && watcher.attempt === attempt;
    this.update({ state: 'connecting', lastError: null });
    watcher.stop = this.provider.watch(watcher.lookupId, {
      status: frame => { if (current()) this.onStatus(watcher, frame); },
      event: raw => {
        if (!current() || this.status.state !== 'ready') return;
        if (raw.roomInfo) {
          const info = { ...this.status.roomInfo, ...raw.roomInfo };
          if (Object.entries(raw.roomInfo).some(([key,value])=>this.status.roomInfo?.[key] !== value)) this.update({roomInfo:info});
          return;
        }
        if (!this.status.roomId && typeof raw.roomId === 'string' && /^\d{13,24}$/.test(raw.roomId)) {
          this.update({ roomId: raw.roomId, lastError: null });
        }
        const context = { ...this.status, source: 'douyinLive' };
        if (raw.diagnostic) this.emit('diagnostic', { source: context.source, reason: raw.diagnostic, sessionId: context.sessionId });
        else this.accept(raw, context);
      },
      closed: () => {
        if (!current()) return;
        watcher.attempt++;
        this.update({ state: 'reconnecting', sessionId: null, roomId: null, lastEventAt: null, lastError: '采集连接中断，正在重试' });
        watcher.timer = setTimeout(() => {
          if (this.watcher === watcher) this.open(watcher);
        }, watcher.retryMs);
        watcher.retryMs = Math.min(watcher.retryMs * 2, 30000);
      }
    });
  }

  onStatus(watcher, frame) {
    if (frame.code === 'ROOM_ONLINE') {
      if (this.status.state === 'ready') return;
      watcher.retryMs = this.retryMs;
      const sessionId = randomUUID();
      this.update({ state: 'ready', sessionId, roomInfo:{}, lastError: null, anchorName: frame.live_name || null });
      this.provider.room(watcher.lookupId).then(room => {
        if (this.watcher !== watcher || this.status.sessionId !== sessionId || !room) return;
        if (typeof room.room_id === 'string' && room.room_id) this.update({ roomId: room.room_id, lastError: null });
      }).catch(() => {
        if (this.status.sessionId === sessionId && !this.status.roomId) this.update({ lastError: '互动已连接，暂未确认长房间 ID' });
      });
    } else if (offlineCodes.has(frame.code) || ['offline', 'ended', 'account_offline'].includes(frame.status)) {
      this.update({ state: 'watching', sessionId: null, roomId: null, lastEventAt: null, lastError: null, anchorName: frame.live_name || this.status.anchorName });
    } else {
      this.update({
        state: 'unavailable', sessionId: null, roomId: null, lastEventAt: null,
        lastError: frame.code === 'ROOM_NOT_FOUND' || frame.status === 'not_found' ? '找不到该主播或直播间' : '上游暂时无法确认房间状态'
      });
    }
  }

  accept(raw, context, runId) {
    const event = normalizeEvent(raw, context);
    if (!event) {
      this.emit('diagnostic', { source: context.source, sessionId: context.sessionId, runId, reason: 'invalid_event' });
      return;
    }
    const now = Date.now();
    const key = context.source + ':' + (runId ?? context.lookupId) + ':' + event.eventId;
    if (raw.eventId != null && (this.seen.get(key) ?? 0) > now) {
      this.emit('diagnostic', { ...event, runId, reason: 'duplicate' });
      return;
    }
    if (raw.eventId != null) {
      this.seen.delete(key);
      this.seen.set(key, now + 5 * 60 * 1000);
      if (this.seen.size > 4096) this.seen.delete(this.seen.keys().next().value);
    }
    if (!runId) this.status.lastEventAt = event.receivedAt;
    this.emit(runId ? 'debug.interaction' : 'interaction', { ...event, runId });
  }

  inject(input) {
    const runId = randomUUID();
    const source = input.scenario ? 'replay' : 'simulator';
    const context = { source, sessionId: 'debug-' + runId };
    const fixture = type => ({ type, actor: { name: '调试观众' }, data: { text: '刚下班' } });
    if (input.scenario === 'disconnect') {
      for (const state of ['watching', 'ready', 'reconnecting', 'ready']) {
        this.emit('diagnostic', { source, runId, reason: 'simulated_status', state });
      }
      return runId;
    }
    let events = [input.event];
    if (input.scenario === 'duplicate') {
      const item = { ...fixture('chat'), eventId: 'duplicate-fixture' };
      events = [item, item];
    }
    if (input.scenario === 'burst') events = Array.from({ length: 20 }, () => fixture('join'));
    if (input.scenario === 'late') events = [{ ...fixture('chat'), occurredAt: Date.now() - 60000 }];
    for (const raw of events) this.accept(raw, context, runId);
    return runId;
  }

  disconnect(broadcast = true) {
    const watcher = this.watcher;
    this.watcher = null;
    clearTimeout(watcher?.timer);
    watcher?.stop?.();
    if (broadcast) this.update({ ...empty });
  }
}
