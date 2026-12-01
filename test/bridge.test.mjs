import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { Bridge } from '../server/bridge.mjs';
import { createApp } from '../server/index.mjs';
import { DouyinLiveProvider, decodeMessage, parseTarget } from '../server/providers/douyin-live.mjs';

let upstream, ws, service, bridge, base, upPort;
let roomId = '7420000000000000001';

before(async () => {
  upstream = createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ data: { room_id: roomId, anchor: { nickname: '测试主播' } } }));
  });
  ws = new WebSocketServer({ server: upstream });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  upPort = upstream.address().port;
  bridge = new Bridge(new DouyinLiveProvider('http://127.0.0.1:' + upPort), { retryMs: 20 });
  service = createApp(bridge).listen(0, '127.0.0.1');
  await once(service, 'listening');
  base = 'http://127.0.0.1:' + service.address().port;
});

after(async () => {
  bridge.disconnect(false);
  for (const socket of ws.clients) socket.terminate();
  ws.close();
  await Promise.all([service, upstream].map(server => new Promise(done => {
    server.close(done);
    server.closeAllConnections();
  })));
});

const endpoint = (path, payload) => fetch(base + '/api/v1' + path, payload == null ? undefined : {
  method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
});
const frame = (socket, body) => socket.send(JSON.stringify(body));
const roomStatus = (socket, code, status) => frame(socket, { type: 'system', event: 'live_status', code, status, live_name: '测试主播' });
const waitFor = async predicate => {
  for (let remaining = 100; remaining > 0; remaining--) {
    if (predicate()) return;
    await new Promise(done => setTimeout(done, 12));
  }
  assert.fail('预期状态未到达');
};

test('本机页面、Range、Host 与写请求 Origin', async () => {
  const page = await fetch(base + '/');
  assert.match(await page.text(), /实时互动/);
  const video = await fetch(base + '/' + encodeURIComponent('欢迎（3 秒）.mp4'), { headers: { Range: 'bytes=0-31' } });
  assert.equal(video.status, 206);
  assert.equal((await video.arrayBuffer()).byteLength, 32);
  const avatar = await fetch(base + '/assets/fans/striped-shirt.jpg');
  assert.equal(avatar.status, 200);
  assert.equal(avatar.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await avatar.arrayBuffer()).slice(0, 2), Uint8Array.from([255, 216]));
  assert.equal((await fetch(base + '/server/index.mjs')).status, 404);
  const rejected = await fetch(base + '/api/v1/debug/inject', { method: 'POST', headers: { Origin: 'https://example.com' } });
  assert.equal(rejected.status, 403);
  assert.equal((await endpoint('/targets/resolve', { kind: 'live_url', value: 'https://v.douyin.com/short/' })).status, 400);
  assert.deepEqual(parseTarget('live_url', 'https://live.douyin.com/test_01/?share=xyz'), {
    lookupId: 'test_01', liveUrl: 'https://live.douyin.com/test_01'
  });
});

test('抖音适配器只把明确的进场与关注动作映射成事件', () => {
  assert.equal(decodeMessage({ method: 'WebcastMemberMessage', action: '1' }).type, 'join');
  assert.equal(decodeMessage({ method: 'WebcastMemberMessage', action: '2' }).diagnostic, 'unknown_join_action');
  assert.equal(decodeMessage({ method: 'WebcastSocialMessage', action: '1' }).type, 'follow');
  assert.equal(decodeMessage({ method: 'WebcastSocialMessage', action: '3' }).diagnostic, 'unknown_social_action');
  assert.equal(decodeMessage({ method: 'WebcastRoomUserSeqMessage' }), null);
});

test('SSE 快照与调试隔离，重复消息只投递一次', async () => {
  const controller = new AbortController();
  try {
    const response = await fetch(base + '/api/v1/events', { signal: controller.signal });
    const reader = response.body.getReader();
    const initial = Buffer.from((await reader.read()).value).toString();
    assert.match(initial, /event: snapshot/);
    const duplicate = await endpoint('/debug/inject', { scenario: 'duplicate' });
    assert.equal(duplicate.status, 202);
    assert.ok((await duplicate.json()).runId);
    const data = bridge.recent.slice(-2);
    assert.equal(data[0].event, 'debug.interaction');
    assert.equal(data[0].data.source, 'replay');
    assert.equal(data[1].data.reason, 'duplicate');
    const late = await endpoint('/debug/inject', { scenario: 'late' });
    assert.equal(late.status, 202);
    const fixture = bridge.recent.at(-1).data;
    assert.ok(Date.parse(fixture.receivedAt) - Date.parse(fixture.occurredAt) >= 59000);
    assert.equal(bridge.status.state, 'idle');
  } finally {
    controller.abort();
  }
});

test('同一绑定两场开关播、获取长房间 ID、断线自动重连', async () => {
  const candidate = await (await endpoint('/targets/resolve', { kind: 'douyin_handle', value: 'test_host' })).json();
  assert.equal(candidate.anchorName, '测试主播');
  const accepted = once(ws, 'connection');
  await endpoint('/live/connect', { mode: 'watch', lookupId: candidate.lookupId });
  const [first, request] = await accepted;
  assert.equal(request.url, '/ws/test_host');
  roomStatus(first, 'ROOM_OFFLINE', 'offline');
  await waitFor(() => bridge.status.state === 'watching');
  roomStatus(first, 'ROOM_ONLINE', 'online');
  await waitFor(() => bridge.status.roomId === roomId);
  const firstSession = bridge.status.sessionId;
  for (let i = 0; i < 2; i++) frame(first, {
    method: 'WebcastChatMessage', common: { msgId: '1234567890123456789' }, content: '刚下班', user: { nickname: '测试观众' }
  });
  await waitFor(() => bridge.recent.some(entry => entry.data.reason === 'duplicate' && entry.data.source === 'douyinLive'));
  assert.equal(bridge.recent.filter(entry => entry.event === 'interaction').length, 1);
  roomStatus(first, 'ROOM_ENDED', 'ended');
  await waitFor(() => bridge.status.state === 'watching');
  assert.equal(bridge.status.roomId, null);
  roomId = '7420000000000000002';
  roomStatus(first, 'ROOM_ONLINE', 'online');
  await waitFor(() => bridge.status.roomId === roomId);
  assert.notEqual(bridge.status.sessionId, firstSession);
  const reconnected = once(ws, 'connection');
  first.terminate();
  const [second] = await reconnected;
  roomStatus(second, 'ROOM_ONLINE', 'online');
  await waitFor(() => bridge.status.state === 'ready');
  await endpoint('/live/disconnect', {});
  assert.equal(bridge.status.state, 'idle');
});

test('分享、表情、礼物连击与房间动态分别映射', () => {
  assert.equal(decodeMessage({method:'WebcastSocialMessage',shareType:1,shareTarget:'chat'}).type,'share');
  assert.equal(decodeMessage({method:'WebcastSocialMessage',action:'1'}).type,'follow');
  assert.equal(decodeMessage({method:'WebcastEmojiChatMessage',defaultContent:'你好'}).data.text,'你好');
  assert.equal(decodeMessage({method:'WebcastEmojiChatMessage'}).diagnostic,'emoji');
  assert.equal(decodeMessage({method:'WebcastFansclubMessage'}).diagnostic,'fansclub');
  assert.equal(decodeMessage({method:'WebcastGiftMessage',groupId:'123'}).data.groupId,'123');
  assert.deepEqual(decodeMessage({method:'WebcastRoomUserSeqMessage',total:8}).roomInfo,{online:'8'});
});
