import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { Bridge } from '../server/bridge.mjs';
import { createApp } from '../server/index.mjs';
import { giftSpeech } from '../server/voice.mjs';
import { doubaoSpeech, doubaoSpeechV3 } from '../server/providers/doubao-speech.mjs';

const gift = (eventId, age = 0) => ({
  sessionId: 'room-1', source: 'douyinLive', type: 'gift', eventId,
  occurredAt: new Date(Date.now() - age).toISOString(), receivedAt: new Date().toISOString(),
  actor: { id: 'viewer', name: '✨建材一哥' }, data: { giftId: '42', name: '大火箭', groupId: '0' }
});
const later = () => new Promise(resolve => setImmediate(resolve));

test('大礼物由 ID 或名称选择情绪，清洗昵称并保留真实礼物名', () => {
  const event = gift('one');
  for (const rules of [['42'], ['大火箭']]) {
    assert.equal(giftSpeech(event, rules).text, '哇！感谢建材一哥送的大火箭！');
    assert.equal(giftSpeech(event, rules).emotion, 'excited');
    assert.match(giftSpeech(event, rules).direction, /激动/);
  }
  event.actor.name = '13812345678';
  assert.deepEqual(giftSpeech(event, []), { text: '谢谢你送的大火箭！', emotion: 'happy',
    direction: '你是画外场控。自然、亲切，轻快地感谢，清楚读出昵称和礼物名。' });
});

test('豆包 3.0 使用独立接口和情绪标签，按行解析并在结束前交付 PCM', async () => {
  let upstream;
  const stream = new ReadableStream({ start(controller) { upstream = controller; } });
  const params = { ...giftSpeech(gift('rocket'), ['大火箭']), speaker: doubaoSpeechV3.defaultSpeaker,
    key: 'test', signal: new AbortController().signal };
  const output = doubaoSpeechV3.synthesize(params, async (url, request) => {
    assert.equal(url, 'https://voice.cn-beijing.volces.com/api/v3/text-to-speech/multi_female_tuanzi_v3_uranus_bigtts/streaming');
    assert.equal(request.method, 'POST');
    assert.equal(request.headers['X-Api-Key'], 'test');
    assert.ok(request.headers['X-Request-Id']);
    assert.equal(request.headers['X-Api-Resource-Id'], undefined);
    assert.equal(request.signal, params.signal);
    assert.deepEqual(JSON.parse(request.body), { model_id: 'doubao-seed-tts-3.0', language_code: 'zh',
      text: '[excited] 哇！感谢建材一哥送的大火箭！', output_format: { format: 'pcm', sample_rate: 24000 } });
    return new Response(stream);
  });
  const first = output.next();
  upstream.enqueue(Buffer.from('{"event":"ready","session_id":"test"}\r\n{"event":"au'));
  upstream.enqueue(Buffer.from('dio","audio":"AQI="}\n{"event":"alignment","alignment":{}}\n'));
  assert.deepEqual((await first).value, Buffer.from([1, 2]));
  upstream.enqueue(Buffer.from('{"event":"audio","audio":"AwQ="}\n{"event":"final","is_final":true,"reason":"TTS_STREAM_FINAL_REASON_CLOSED"}'));
  upstream.close();
  assert.deepEqual((await output.next()).value, Buffer.from([3, 4]));
  assert.equal((await output.next()).done, true);
});

test('豆包 3.0 普通礼物采用轻快语气，流式错误和中断不会报告成功', async () => {
  const params = { ...giftSpeech(gift('ordinary'), []), speaker: 'custom', key: 'test' };
  const synthesize = body => doubaoSpeechV3.synthesize(params, async (_url, request) => {
    assert.equal(JSON.parse(request.body).text, '[happy] 谢谢建材一哥送的大火箭！');
    return new Response(body);
  }).next();
  await assert.rejects(synthesize('{"event":"error","error":{"code":"invalid_voice"}}'), { providerCode: 'invalid_voice' });
  await assert.rejects(synthesize('{"event":"ready"}\n'), /中断/);
  await assert.rejects(synthesize('{"event":"ready"}\n{"event":"final","reason":"unexpected"}'), /未正常结束/);
  await assert.rejects(synthesize('{"event":"audio","audio":"AQI="}'), /无效/);
});

test('豆包 2.0 适配器在结束帧之前交付 PCM，处理拆包、错误码和截断', async () => {
  let upstream;
  const stream = new ReadableStream({ start(controller) { upstream = controller; } });
  const params = { text: '谢谢', direction: '带笑意', speaker: 'voice', key: 'test', signal: new AbortController().signal };
  const output = doubaoSpeech.synthesize(params, async (url, request) => {
    assert.match(url, /\/unidirectional\/sse$/);
    assert.equal(request.headers['X-Api-Key'], 'test');
    assert.equal(request.headers['X-Api-Resource-Id'], 'seed-tts-2.0');
    assert.equal(request.signal, params.signal);
    const { req_params: body } = JSON.parse(request.body);
    assert.deepEqual(body.audio_params, { format: 'pcm', sample_rate: 24000 });
    assert.deepEqual(JSON.parse(body.additions).context_texts, ['带笑意']);
    return new Response(stream);
  });
  const next = output.next();
  upstream.enqueue(Buffer.from('event: 352\r\nda'));
  upstream.enqueue(Buffer.from('ta: {"code":0,"data":"AQI="}\r\n\r\n'));
  assert.deepEqual((await next).value, Buffer.from([1, 2]));
  upstream.enqueue(Buffer.from('event: 152\ndata: {"code":20000000,"data":null}\n\n'));
  assert.equal((await output.next()).done, true);
  for (const body of ['data: {"code":45000000}\n\n', 'event: 351\n']) {
    await assert.rejects(doubaoSpeech.synthesize(params, async () => new Response(body)).next());
  }
});

test('首次使用默认 3.0，重启保留已有的 2.0 音色，切换模型后需单独配置密钥', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'studio-voice-settings-'));
  const start = async () => {
    const service = createApp(new Bridge({}), { directory }).listen(0, '127.0.0.1');
    await once(service, 'listening');
    const url = 'http://127.0.0.1:' + service.address().port + '/api/v1/voice';
    return {
      read: async () => (await fetch(url)).json(),
      save: async body => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json',
        Origin: new URL(url).origin }, body: JSON.stringify(body) })).json(),
      close: () => new Promise(resolve => service.close(resolve))
    };
  };
  let app = await start();
  t.after(async () => { await app.close(); await rm(directory, { recursive: true }); });
  const fresh = await app.read();
  assert.equal(fresh.provider, doubaoSpeechV3.id);
  assert.equal(fresh.speaker, doubaoSpeechV3.defaultSpeaker);
  assert.equal(fresh.configured, false);
  assert.deepEqual(fresh.providers.map(p => p.id), [doubaoSpeechV3.id, doubaoSpeech.id]);
  const legacy = await app.save({ ...fresh, provider: doubaoSpeech.id, speaker: 'custom_v2', key: 'legacy-key' });
  assert.equal(legacy.hasKey, true);
  await app.close();
  app = await start();
  assert.deepEqual(await app.read(), legacy);
  const switched = await app.save({ ...legacy, provider: doubaoSpeechV3.id, speaker: doubaoSpeechV3.defaultSpeaker });
  assert.equal(switched.hasKey, false);
  assert.equal(switched.configured, false);
});

test('语音 HTTP 路由可替换适配器，拒绝旧事件并把播放端取消传到上游', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'studio-voice-'));
  const bridge = new Bridge({});
  bridge.update({ state: 'ready', sessionId: 'room-1' });
  let calls = 0, stopped;
  const aborted = new Promise(resolve => { stopped = resolve; });
  const adapter = { id: 'test', label: '测试', defaultSpeaker: 'test', requiresKey: false, sampleRate: 16000,
    async *synthesize({ signal, direction, text }) {
      calls++;
      assert.match(direction, /激动/);
      assert.match(text, /建材一哥送的大火箭/);
      yield Buffer.from([1, 2]);
      await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
      stopped();
    } };
  const service = createApp(bridge, { directory, speechAdapters: [adapter] }).listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(async () => { service.closeAllConnections(); await new Promise(resolve => service.close(resolve)); await rm(directory, { recursive: true }); });
  const origin = 'http://127.0.0.1:' + service.address().port;
  const post = (path, body, signal) => fetch(origin + '/api/v1/voice' + path, { method: 'POST', signal,
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await fetch(origin + '/voice.js')).status, 200);
  const settings = await (await fetch(origin + '/api/v1/voice')).json();
  assert.equal(settings.hasKey, false);
  assert.equal(settings.configured, true);
  const saved = await (await post('', { ...settings, key: 'test-key' })).json();
  assert.equal(saved.hasKey, true);
  assert.equal('key' in saved, false);
  const request = (id, signal) => post('/speech', { sessionId: 'room-1', eventId: id }, signal);
  bridge.emit('interaction', gift('late', 1500));
  assert.equal((await request('late')).status, 410);
  assert.equal((await request('absent')).status, 404);
  assert.equal(calls, 0);
  const first = gift('fresh');
  first.data.groupId = 'same-combo';
  bridge.emit('interaction', first);
  const controller = new AbortController();
  const response = await request('fresh', controller.signal);
  assert.equal(response.headers.get('X-Sample-Rate'), '16000');
  assert.deepEqual((await response.body.getReader().read()).value, new Uint8Array([1, 2]));
  controller.abort();
  await aborted;
  const repeat = gift('next-frame');
  repeat.data.groupId = first.data.groupId;
  bridge.emit('interaction', repeat);
  assert.equal((await request('next-frame')).status, 409);
  assert.equal(calls, 1);
});

test('语音队列独立于视频，过期开口、关闭后返回和被抢占的流均不播放', async () => {
  const requests = [], sounds = [];
  const GiftVoice = vm.runInNewContext((await readFile(new URL('../voice.js', import.meta.url), 'utf8')) + '\nGiftVoice', {
    Date, AbortController, setTimeout, clearTimeout,
    fetch: (_url, options) => new Promise(resolve => requests.push({ resolve, signal: options.signal }))
  });
  const gain = () => ({ gain: { setTargetAtTime() {} }, connect() {}, disconnect() {} });
  const mixer = { voiceGain: gain(), videoGain: gain(), context: { state: 'running', currentTime: 1,
    createGain: gain, createBuffer: (_n, count, rate) => ({ duration: count / rate, getChannelData: () => new Float32Array(count) }),
    createBufferSource: () => ({ connect() {}, disconnect() {}, start() { sounds.push(this); }, stop() { this.stopped = true; } }) } };
  const voice = new GiftVoice();
  const notes = [];
  const feed = (event) => voice.accept(event, message => notes.push([event.eventId, message]));
  const enable = () => { voice.enable('room-1', mixer, { bigGifts: ['42'], volume: 90, duck: 45 }); voice.enabledAt -= 1; };
  const audio = () => new Response(new Uint8Array([66, 10, 1, 2]), { headers: { 'X-Sample-Rate': '24000' } });
  feed(gift('off'));
  enable();
  feed(gift('too-old', 1200));
  assert.equal(requests.length, 0);
  const small = gift('small');
  small.data = { name: '鲜花', giftId: '1' };
  feed(small);
  feed(gift('rocket'));
  assert.equal(requests[0].signal.aborted, true);
  requests[0].resolve(audio());
  requests[1].resolve(audio());
  await later();
  assert.equal(sounds.length, 1);
  assert.deepEqual(notes.filter(([, msg]) => msg === '开始播报'), [['rocket', '开始播报']]);
  voice.disable();
  assert.equal(sounds[0].stopped, true);
  enable();
  feed(gift('cancel'));
  voice.disable();
  enable();
  requests[2].resolve(audio());
  await later();
  assert.equal(sounds.length, 1);
  const delayed = gift('before-rearm');
  delayed.occurredAt = new Date(voice.enabledAt - 50).toISOString();
  feed(delayed);
  assert.deepEqual(notes.at(-1), ['before-rearm', '启用前的礼物']);
  assert.equal(requests.length, 3);
  feed(gift('slow'));
  voice.active.at -= 3000;
  requests[3].resolve(audio());
  await later();
  assert.equal(sounds.length, 1);
  assert.deepEqual(notes.at(-1), ['slow', '已错过开口时限']);
  voice.disable();
});
