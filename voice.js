"use strict";

// The live voice queue has its own clock and never waits for the video player.
class GiftVoice {
  session = null;
  active = null;
  waiting = null;
  groups = new Set();

  enable(session, mixer, settings) {
    this.session = session;
    this.enabledAt = Date.now();
    this.mixer = mixer;
    this.configure(settings);
  }

  configure(settings) {
    this.settings = settings;
    if (this.mixer) this.mixer.voiceGain.gain.value = settings.volume / 100;
    if (this.active?.started) this.duck(true);
  }

  duck(speaking) {
    const { context, videoGain } = this.mixer;
    videoGain.gain.setTargetAtTime(speaking ? (100 - this.settings.duck) / 100 : 1, context.currentTime, 0.025);
  }

  disable() {
    this.session = null;
    if (this.waiting) this.dropWaiting('场控已关闭');
    if (this.active) this.finish(this.active, '场控已关闭');
  }

  accept(event, note) {
    if (event.type !== 'gift' || event.source !== 'douyinLive') return;
    if (event.sessionId !== this.groupSession) {
      this.groupSession = event.sessionId;
      this.groups.clear();
    }
    const group = event.data.groupId;
    const id = group && group !== '0' ? JSON.stringify([event.actor?.id, event.data.giftId, group]) : event.eventId;
    const seen = this.groups.has(id);
    this.groups.add(id);
    if (this.groups.size > 2048) this.groups.delete(this.groups.values().next().value);
    if (!this.session || this.session !== event.sessionId) return;
    if (seen) return note('重复礼物');
    const received = Date.parse(event.receivedAt);
    const at = Math.min(received, Date.parse(event.occurredAt) || received);
    if (at <= this.enabledAt) return note('启用前的礼物');
    if (!(Date.now() < at + 1000)) return note('已错过合成时限');
    const job = { event, at, note, big: [event.data.giftId, event.data.name].some(v => this.settings.bigGifts.includes(v)) };
    if (!this.active) return this.start(job);
    if (job.big && !this.active.big && !this.active.started) {
      this.finish(this.active, '大礼物优先', false);
      return this.start(job);
    }
    if (this.waiting) {
      if (!job.big || this.waiting.big) return note('场控繁忙');
      this.dropWaiting('大礼物优先');
    }
    this.waiting = job;
    note('等待播报');
    job.timer = setTimeout(() => this.dropWaiting('已错过合成时限'), at + 1000 - Date.now());
  }

  dropWaiting(reason) {
    const job = this.waiting;
    if (!job) return;
    this.waiting = null;
    clearTimeout(job.timer);
    job.note(reason);
  }

  finish(job, reason, advance = true) {
    if (this.active !== job) return;
    this.active = null;
    clearTimeout(job.timer);
    clearTimeout(job.stall);
    job.controller.abort();
    const now = this.mixer.context.currentTime;
    if (job.started) {
      job.gain.gain.setTargetAtTime(0, now, 0.004);
      this.duck(false);
    }
    for (const node of job.nodes) {
      node.onended = () => node.disconnect();
      node.stop(now + 0.015);
    }
    const gain = job.gain;
    setTimeout(() => gain.disconnect(), 20);
    job.note(reason);
    if (advance && this.waiting && this.session) {
      const next = this.waiting;
      this.waiting = null;
      clearTimeout(next.timer);
      this.start(next);
    }
  }

  async start(job) {
    if (Date.now() >= job.at + 1000) return job.note('已错过合成时限');
    const { context, voiceGain } = this.mixer;
    if (context.state !== 'running') return job.note('音频输出未就绪');
    this.active = job;
    job.controller = new AbortController();
    job.nodes = new Set();
    job.gain = context.createGain();
    job.gain.connect(voiceGain);
    job.timer = setTimeout(() => this.finish(job, '已错过开口时限'), job.at + 2500 - Date.now());
    job.note('请求合成');
    try {
      const { eventId, sessionId } = job.event;
      const response = await fetch('/api/v1/voice/speech', { method: 'POST', signal: job.controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, sessionId }) });
      if (!response.ok) throw Error((await response.json()).error?.message || '语音服务不可用');
      const rate = Number(response.headers.get('X-Sample-Rate'));
      if (!Number.isInteger(rate) || rate < 8000 || rate > 96000) throw Error('音频采样率无效');
      const reader = response.body.getReader();
      let carry;
      while (this.active === job) {
        const { done, value } = await reader.read();
        if (this.active !== job) return;
        if (done) break;
        let bytes = value;
        if (carry !== undefined) {
          bytes = new Uint8Array(value.length + 1);
          bytes[0] = carry;
          bytes.set(value, 1);
        }
        carry = bytes.length % 2 ? bytes[bytes.length - 1] : undefined;
        const samples = Math.floor(bytes.length / 2);
        if (!samples) continue;
        if (!job.received) { job.received = true; job.note('首段返回'); }
        const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
        let first = 0;
        if (!job.started) {
          while (first < samples && Math.abs(view.getInt16(first * 2, true)) < 32) first++;
        }
        if (first === samples) continue;
        const buffer = context.createBuffer(1, samples - first, rate);
        const channel = buffer.getChannelData(0);
        for (let i = first; i < samples; i++) channel[i - first] = view.getInt16(i * 2, true) / 32768;
        const now = context.currentTime;
        const startAt = Math.max(job.endAt || 0, now + 0.012);
        if (context.state !== 'running') throw Error('音频输出已暂停');
        if (!job.started && Date.now() + (startAt - now + (context.outputLatency || 0) + (context.baseLatency || 0)) * 1000 >= job.at + 2500) {
          throw Error('已错过开口时限');
        }
        if (job.started && now > job.endAt + 0.25) throw Error('语音流中断');
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(job.gain);
        job.nodes.add(node);
        node.onended = () => {
          node.disconnect();
          job.nodes.delete(node);
          if (job.complete && !job.nodes.size) this.finish(job, '已播完');
        };
        node.start(startAt);
        job.endAt = startAt + buffer.duration;
        if (!job.started) {
          job.started = true;
          clearTimeout(job.timer);
          this.duck(true);
          job.note('开始播报');
        }
        clearTimeout(job.stall);
        job.stall = setTimeout(() => this.finish(job, '语音流中断'), (job.endAt - now + 0.25) * 1000);
      }
      if (this.active !== job) return;
      if (carry !== undefined || !job.started) throw Error('未收到完整语音');
      clearTimeout(job.stall);
      job.complete = true;
      job.note('合成完成');
      if (!job.nodes.size) this.finish(job, '已播完');
    } catch (error) {
      this.finish(job, error.message || '语音流中断');
    }
  }
}
