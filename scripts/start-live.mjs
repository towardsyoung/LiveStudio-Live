import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const version = 'v2.3.2';
const commit = '3b0c44876c2a9221cb11d27041af83720b9210c5';
const archiveHash = '635854e547cd2a0021a7d5b2497e5deb19cc89af3a9f398eda56040ce07aa9cd';
const toolDir = join(root, '.livestudio-tools');
const host = '127.0.0.1';
const children = new Set();
let stopping = false;

function launch(command, args, { cwd = root, env = process.env } = {}) {
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', 'inherit', 'inherit'] });
  children.add(child);
  const done = new Promise(resolve => {
    child.once('error', error => resolve({ error }));
    child.once('exit', (code, signal) => resolve({ code, signal }));
  }).finally(() => children.delete(child));
  return { child, done };
}

async function run(command, args, options) {
  if (stopping) throw new Error('启动已停止');
  const { done } = launch(command, args, options);
  const result = await done;
  if (result.error?.code === 'ENOENT') throw new Error('找不到 ' + command);
  if (result.code !== 0) throw new Error(command + ' 执行失败（' + (result.code ?? result.signal ?? '启动失败') + '）');
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch {}
    }
  }
  setTimeout(() => {
    for (const child of children) {
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch {}
      }
    }
  }, 3000).unref();
}
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

function reservePort(port = 0) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(port, host, () => {
      const selected = probe.address().port;
      probe.close(error => error ? reject(error) : resolve(selected));
    });
  });
}

async function nativeCollector() {
  const buildArch = { arm64: 'arm64', x64: 'amd64' }[process.arch];
  if (!buildArch) throw new Error('当前 Mac 的处理器架构不受支持');
  const binary = join(toolDir, 'douyinlive-' + commit.slice(0, 12) + '-' + buildArch + '-loopback-1');
  try {
    await access(binary, constants.X_OK);
    return binary;
  } catch {}

  try {
    await run('go', ['version']);
  } catch (error) {
    if (error.message !== '找不到 go') throw error;
    throw new Error('首次准备原生采集器需要 Go。安装后重新运行 npm run live。');
  }
  console.log('正在准备 douyinLive ' + version + ' 原生采集器，首次需要下载和编译。');
  await mkdir(toolDir, { recursive: true, mode: 0o700 });
  const buildDir = await mkdtemp(join(toolDir, 'build-'));
  try {
    const archive = join(buildDir, 'source.tar.gz');
    await run('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '2', '--max-time', '60',
      'https://codeload.github.com/jwwsjlm/douyinLive/tar.gz/' + commit, '--output', archive]);
    if (createHash('sha256').update(await readFile(archive)).digest('hex') !== archiveHash) {
      throw new Error('douyinLive 源码校验失败');
    }
    await run('tar', ['-xzf', archive, '-C', buildDir, '--strip-components=1']);
    const listener = join(buildDir, 'internal/server/app.go');
    const source = await readFile(listener, 'utf8');
    const bind = 'addr := ":" + strconv.Itoa(';
    if (source.split(bind).length !== 3) throw new Error('无法校验 douyinLive 的监听代码');
    await writeFile(listener, source.replaceAll(bind, 'addr := "127.0.0.1:" + strconv.Itoa('));
    const built = join(buildDir, 'douyinlive');
    await run('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags',
      '-s -w -X main.buildTag=' + version + ' -X main.buildCommit=' + commit.slice(0, 12) + ' -X main.buildSource=livestudio-native',
      '-o', built, './cmd/main'], {
      cwd: buildDir,
      env: { ...process.env, CGO_ENABLED: '0', GOOS: 'darwin', GOARCH: buildArch, GOTOOLCHAIN: 'go1.27.3+auto' }
    });
    await copyFile(join(buildDir, 'LICENSE'), join(toolDir, 'douyinLive-LICENSE'));
    await rename(built, binary);
    return binary;
  } finally {
    await rm(buildDir, { recursive: true, force: true });
  }
}

async function waitReady(url, headers, service) {
  const deadline = Date.now() + 12000;
  while (!stopping && service.child.exitCode === null && service.child.signalCode === null && Date.now() < deadline) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(800) });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {}
    await delay(180);
  }
  throw new Error('服务未就绪，请检查上方启动日志');
}

async function main() {
  if (process.platform !== 'darwin') throw new Error('原生一键启动目前支持 macOS');
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('需要 Node.js 22 或更新版本');
  const uiPort = Number(process.env.LIVESTUDIO_PORT ?? 8000);
  if (!Number.isInteger(uiPort) || uiPort < 1 || uiPort > 65535) throw new Error('LIVESTUDIO_PORT 必须是有效端口');
  try {
    await reservePort(uiPort);
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      throw new Error('工作台端口 ' + uiPort + ' 已占用。可停止原来的工作台后再启动，或指定另一个 LIVESTUDIO_PORT。');
    }
    throw error;
  }

  try {
    import.meta.resolve('express');
    import.meta.resolve('ws');
  } catch {
    console.log('正在安装 LiveStudio 的 Node.js 依赖。');
    await run('npm', ['ci', '--no-audit', '--no-fund']);
  }
  const binary = await nativeCollector();
  if (stopping) return;
  const collectorPort = await reservePort();
  const collectorUrl = 'http://' + host + ':' + collectorPort;
  const key = randomBytes(24).toString('hex');
  const configPath = join(toolDir, 'native-defaults.yaml');
  await writeFile(configPath, '{}\n', { mode: 0o600, flag: 'wx' }).catch(error => {
    if (error.code !== 'EEXIST') throw error;
  });
  const collectorEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(PATH|HOME|TMPDIR|TZ|LANG|LC_[A-Z_]+|(HTTP|HTTPS|ALL|NO)_PROXY)$/i.test(name)
  ));
  const collector = launch(binary, ['--config', configPath, '--port', String(collectorPort)], {
    cwd: toolDir, env: { ...collectorEnv, APP_API_KEY: key }
  });
  await waitReady(collectorUrl + '/api/v1/capabilities', { Authorization: 'Bearer ' + key }, collector);
  if (stopping) return;
  const workbench = launch(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, LIVESTUDIO_PORT: String(uiPort), DOUYINLIVE_URL: collectorUrl, DOUYINLIVE_API_KEY: key }
  });
  const url = 'http://' + host + ':' + uiPort + '/';
  await waitReady(url + 'api/v1/live/status', {}, workbench);
  console.log('工作台和原生采集器已就绪。按 Ctrl+C 同时停止。');
  if (!process.argv.includes('--no-open')) {
    await run('open', ['-a', 'Google Chrome', url]).catch(() => console.log('请在 Chrome 打开 ' + url));
  }
  const result = await Promise.race([
    collector.done.then(() => 'douyinLive'),
    workbench.done.then(() => 'LiveStudio')
  ]);
  if (!stopping) throw new Error(result + ' 已退出');
}

main().catch(error => {
  if (stopping) return;
  console.error('启动失败。' + error.message);
  stop(1);
});
