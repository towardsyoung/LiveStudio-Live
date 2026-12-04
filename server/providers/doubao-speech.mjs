import { randomUUID } from 'node:crypto';

const providerError = code => Object.assign(Error('豆包合成失败'), { providerCode: code });

async function* lines(body) {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true });
    let end;
    while ((end = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, end).trim();
      pending = pending.slice(end + 1);
      if (line) yield line;
    }
  }
  const last = (pending + decoder.decode()).trim();
  if (last) yield last;
}

// Both APIs return mono PCM16LE, but use different wire protocols and voice IDs.
export const doubaoSpeechV3 = {
  id: 'doubao-v3',
  label: '豆包语音合成 3.0',
  requiresKey: true,
  defaultSpeaker: 'multi_female_tuanzi_v3_uranus_bigtts',
  sampleRate: 24000,
  async *synthesize({ text, emotion, speaker, key, signal }, request = fetch) {
    const url = 'https://voice.cn-beijing.volces.com/api/v3/text-to-speech/' + encodeURIComponent(speaker) + '/streaming';
    const response = await request(url, {
      method: 'POST', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': key, 'X-Request-Id': randomUUID() },
      body: JSON.stringify({
        model_id: 'doubao-seed-tts-3.0', language_code: 'zh',
        text: (emotion === 'excited' ? '[excited] ' : '[happy] ') + text,
        output_format: { format: 'pcm', sample_rate: this.sampleRate }
      })
    });
    if (!response.ok || !response.body) throw providerError(response.status);
    let ready = false;
    for await (const line of lines(response.body)) {
      const frame = JSON.parse(line);
      switch (frame.event) {
        case 'error': throw providerError(frame.error?.code);
        case 'ready': ready = true; break;
        case 'audio': {
          if (!ready || typeof frame.audio !== 'string') throw Error('无效的豆包语音片段');
          const pcm = Buffer.from(frame.audio, 'base64');
          if (!pcm.length) throw Error('空的豆包语音片段');
          yield pcm;
          break;
        }
        case 'final':
          if (!ready || frame.reason !== 'TTS_STREAM_FINAL_REASON_CLOSED') throw Error('豆包合成未正常结束');
          return;
      }
    }
    throw Error('豆包语音流意外中断');
  }
};

// Speech adapters yield mono signed 16-bit little-endian PCM at sampleRate.
export const doubaoSpeech = {
  id: 'doubao',
  label: '豆包语音合成 2.0',
  requiresKey: true,
  defaultSpeaker: 'zh_female_vv_uranus_bigtts',
  sampleRate: 24000,
  async *synthesize({ text, direction, speaker, key, signal }, request = fetch) {
    const response = await request('https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse', {
      method: 'POST', redirect: 'error', signal,
      headers: {
        'Content-Type': 'application/json', Accept: 'text/event-stream',
        'X-Api-Key': key, 'X-Api-Resource-Id': 'seed-tts-2.0', 'X-Api-Request-Id': randomUUID()
      },
      body: JSON.stringify({
        user: { uid: 'livestudio' },
        req_params: { text, speaker, audio_params: { format: 'pcm', sample_rate: this.sampleRate },
          additions: JSON.stringify({ context_texts: [direction] }) }
      })
    });
    if (!response.ok || !response.body) throw providerError(response.status);
    for await (const line of lines(response.body)) {
      if (!line.startsWith('data:')) continue;
      const frame = JSON.parse(line.slice(5));
      if (frame.code !== 0 && frame.code !== 20000000) throw providerError(frame.code);
      if (typeof frame.data === 'string' && frame.data.length) yield Buffer.from(frame.data, 'base64');
      if (frame.code === 20000000) return;
    }
    throw Error('豆包语音流意外中断');
  }
};
