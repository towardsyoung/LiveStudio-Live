import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, mkdir, rename, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/index.mjs';

test('刷新后读取 demo 实际文件，同名替换保留名称，新名称和无封面视频可访问', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'studio-catalog-'));
  const server = createApp({}, { demoDirectory: directory }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true });
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function catalog(path = '/') {
    const response = await fetch(origin + path);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const html = await response.text();
    return JSON.parse(html.match(/<script id="demo-catalog" type="application\/json">([^<]*)<\/script>/)[1]);
  }
  assert.deepEqual(await catalog(), []);
  const name = '待机 #1';
  const source = join(directory, name + '.mp4');
  await writeFile(source, '123456');
  await mkdir(join(directory, 'assets'));
  const cover = join(directory, 'assets', name + '.jpg');
  await writeFile(cover, 'poster');
  const fresh = new Date(Date.now() + 2000);
  await utimes(cover, fresh, fresh);
  const [first] = await catalog('/index.html');
  assert.equal(first.name, name);
  assert.equal(await (await fetch(origin + first.poster)).text(), 'poster');
  const range = await fetch(origin + first.url, { headers: { Range: 'bytes=1-3' } });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), '234');
  await writeFile(source, 'updated video');
  const newer = new Date(+fresh + 2000);
  await utimes(source, newer, newer);
  const [replaced] = await catalog();
  assert.equal(replaced.name, name);
  assert.notEqual(replaced.url, first.url);
  assert.equal(replaced.poster, null);
  assert.equal(await (await fetch(origin + replaced.url)).text(), 'updated video');
  await rename(source, join(directory, '新片.webm'));
  await writeFile(join(directory, 'ignored.txt'), 'ignore');
  assert.deepEqual((await catalog()).map(item => item.name), ['新片']);
  assert.equal((await fetch(origin + '/demo/ignored.txt')).status, 404);
});
