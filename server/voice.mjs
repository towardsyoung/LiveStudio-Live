import { once } from 'node:events';
import { doubaoSpeech, doubaoSpeechV3 } from './providers/doubao-speech.mjs';

function spokenName(value, limit) {
  const name = String(value || '').normalize('NFKC').replace(/[^\p{Script=Han}a-zA-Z0-9 ]/gu, '').trim();
  if (!name || name.length > limit || /\d{7}|https?|微信|加微|私聊/i.test(name)) return '';
  return name;
}

export function giftSpeech(event, bigGifts) {
  const name = spokenName(event.actor?.name, 16) || '你';
  const gift = spokenName(event.data?.name, 20) || '礼物';
  const big = bigGifts.includes(event.data?.giftId) || bigGifts.includes(event.data?.name);
  return {
    emotion: big ? 'excited' : 'happy',
    text: (big ? '哇！感谢' : '谢谢') + name + '送的' + gift + '！',
    direction: big ? '你是画外场控。先惊喜，再带着笑意激动地感谢，重读礼物名，昵称念清楚，不喊叫。' :
      '你是画外场控。自然、亲切，轻快地感谢，清楚读出昵称和礼物名。'
  };
}

export function voiceRoutes(app, bridge, store, { speechAdapters = [doubaoSpeechV3, doubaoSpeech], speechRequest = fetch } = {}) {
  const adapters = new Map(speechAdapters.map(adapter => [adapter.id, adapter]));
  const attempted = new Set();
  let attemptedSession;
  const first = speechAdapters[0];
  const defaults = { provider: first.id, speaker: first.defaultSpeaker, bigGifts: ['大火箭'], volume: 90, duck: 45, key: '' };
  const read = db => {
    const row = db.prepare('SELECT value FROM settings WHERE id=2').get();
    return row ? { ...defaults, ...JSON.parse(row.value) } : { ...defaults };
  };
  const publicSettings = ({ key, ...values }) => ({ ...values, hasKey: Boolean(key),
    configured: adapters.has(values.provider) && (!adapters.get(values.provider).requiresKey || Boolean(key)),
    providers: speechAdapters.map(({ id, label, defaultSpeaker, requiresKey }) => ({ id, label, defaultSpeaker, requiresKey })) });
  const error = (res, status, message) => res.status(status).json({ error: { message } });

  app.get('/api/v1/voice', (req, res) => res.json(publicSettings(read(store(req)))));
  app.post('/api/v1/voice', (req, res) => {
    const { provider, speaker, bigGifts, volume, duck, key } = req.body ?? {};
    const percent = n => Number.isInteger(n) && n >= 0 && n <= 100;
    if (!adapters.has(provider) || typeof speaker !== 'string' || !/^[\w.-]{1,128}$/.test(speaker) ||
        !Array.isArray(bigGifts) || bigGifts.length > 64 || bigGifts.some(v => typeof v !== 'string' || !v.trim() || v.length > 80) ||
        !percent(volume) || !percent(duck) || (key !== undefined && (typeof key !== 'string' || key.length > 512 || /[\r\n]/.test(key)))) {
      return error(res, 400, '请检查音色 ID、大礼物列表、音量和密钥');
    }
    const db = store(req), previous = read(db);
    const next = { provider, speaker, bigGifts: [...new Set(bigGifts.map(v => v.trim()))], volume, duck,
      key: key?.trim() ?? (provider === previous.provider ? previous.key : '') };
    db.prepare('INSERT OR REPLACE INTO settings VALUES(2,?)').run(JSON.stringify(next));
    res.json(publicSettings(next));
  });

  app.post('/api/v1/voice/speech', async (req, res) => {
    const { sessionId, eventId } = req.body ?? {};
    if (!sessionId || bridge.status?.state !== 'ready' || bridge.status.sessionId !== sessionId) {
      return error(res, 409, '直播会话已结束');
    }
    const entry = bridge.recent.find(({ event, data }) => event === 'interaction' && data.type === 'gift' &&
      data.source === 'douyinLive' && data.sessionId === sessionId && data.eventId === eventId);
    if (!entry) return error(res, 404, '礼物事件不可用');
    const event = entry.data, received = Date.parse(event.receivedAt);
    const origin = Math.min(received, Date.parse(event.occurredAt) || received);
    const cfg = read(store(req));
    const adapter = adapters.get(cfg.provider);
    if (!adapter || (adapter.requiresKey && !cfg.key)) return error(res, 409, '请先完成语音模型配置');
    if (!(Date.now() < origin + 1000)) return error(res, 410, '已错过合成时限');
    if (attemptedSession !== sessionId) {
      attemptedSession = sessionId;
      attempted.clear();
    }
    const group = event.data.groupId;
    const identity = group && group !== '0' ? JSON.stringify([event.actor?.id, event.data.giftId, group]) : eventId;
    if (attempted.has(identity)) return error(res, 409, '该礼物已处理');
    attempted.add(identity);
    if (attempted.size > 2048) attempted.delete(attempted.values().next().value);
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once('close', cancel);
    const firstAudioTimer = setTimeout(cancel, Math.max(0, origin + 2500 - Date.now()));
    const endTimer = setTimeout(cancel, 12000);
    let sent = false;
    try {
      const audio = adapter.synthesize({ ...giftSpeech(event, cfg.bigGifts), speaker: cfg.speaker, key: cfg.key,
        signal: controller.signal }, speechRequest);
      for await (const pcm of audio) {
        controller.signal.throwIfAborted();
        if (!pcm.length) continue;
        if (!sent) {
          if (Date.now() >= origin + 2500) throw Error('已错过开口时限');
          clearTimeout(firstAudioTimer);
          res.set({ 'Content-Type': 'application/octet-stream', 'X-Sample-Rate': String(adapter.sampleRate) });
          sent = true;
        }
        if (!res.write(pcm)) await once(res, 'drain', { signal: controller.signal });
      }
      if (!sent) throw Error('语音服务未返回音频');
      res.end();
    } catch (e) {
      if (!res.destroyed && !res.headersSent) {
        const late = controller.signal.aborted || Date.now() >= origin + 2500;
        error(res, late ? 410 : 502, late ? '语音超时' :
          (e.providerCode != null && /^[a-zA-Z0-9_.-]{1,64}$/.test(String(e.providerCode))
            ? adapter.label + ' 返回错误 ' + e.providerCode : '语音服务未返回完整音频'));
      } else if (!res.destroyed) res.destroy();
    } finally {
      clearTimeout(firstAudioTimer);
      clearTimeout(endTimer);
      res.off('close', cancel);
      cancel();
    }
  });
}
