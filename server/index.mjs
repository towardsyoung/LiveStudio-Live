import { decisionRoutes } from './decisions.mjs';
import { settingsStore } from './settings-store.mjs';
import { voiceRoutes } from './voice.mjs';
import { demoMediaRoutes } from './demo-media.mjs';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Bridge } from './bridge.mjs';
import { eventTypes } from './events.mjs';
import { DouyinLiveProvider, parseTarget } from './providers/douyin-live.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const frontend = new Set(['index.html', 'style.css', 'app.js', 'audience.js', 'interaction.js', 'recorder.js', 'voice.js', '使用说明.txt']);

export function createApp(bridge, options) {
  const app = express();
  app.disable('x-powered-by');

  function error(res, status, code, message) {
    res.status(status).json({ error: { code, message } });
  }

  app.use('/api/v1', (req, res, next) => {
    const host = req.get('host');
    if (!/^127\.0\.0\.1(?::\d+)?$/.test(host ?? '') ||
        (req.get('origin') && req.get('origin') !== 'http://' + host) ||
        (req.method !== 'GET' && req.get('origin') !== 'http://' + host)) {
      return error(res, 403, 'local_origin_required', '请通过 LiveStudio 本机地址操作');
    }
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/v1/decide', express.json({ limit: '1mb' }));
  app.use('/api/v1', express.json({ limit: '16kb' }));

  app.post('/api/v1/targets/resolve', async (req, res) => {
    const target = parseTarget(req.body?.kind, req.body?.value);
    if (!target) return error(res, 400, 'invalid_target', '请填写抖音号或 live.douyin.com 的完整直播链接');
    try {
      res.json(await bridge.resolve(target));
    } catch {
      error(res, 503, 'provider_unavailable', '采集服务不可用或查询超时，请检查 douyinLive 后重试');
    }
  });

  app.post('/api/v1/live/connect', (req, res) => {
    const target = parseTarget('douyin_handle', req.body?.lookupId);
    if (!target || !['manual', 'watch'].includes(req.body?.mode)) {
      return error(res, 400, 'invalid_target', '请先确认主播或填写完整直播链接');
    }
    res.json(bridge.connect(target.lookupId));
  });

  app.post('/api/v1/live/disconnect', (_req, res) => {
    bridge.disconnect();
    res.json(bridge.status);
  });

  app.get('/api/v1/live/status', (_req, res) => res.json(bridge.status));

  app.get('/api/v1/events', (_req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (event, data) => {
      if (res.destroyed) return;
      if (res.writableLength > 256 * 1024) return res.destroy();
      res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
    };
    const unsubscribe = bridge.subscribe(send);
    const heartbeat = setInterval(() => send('heartbeat', {}), 15000);
    res.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.post('/api/v1/debug/inject', (req, res) => {
    const { event, scenario } = req.body ?? {};
    if (scenario ? !['duplicate', 'burst', 'late', 'disconnect'].includes(scenario) :
      (!eventTypes.has(event?.type) || (event.type === 'chat' && (typeof event.data?.text !== 'string' || !event.data.text.trim())))) {
      return error(res, 400, 'invalid_fixture', '请选择预设或填写有效的测试事件');
    }
    res.status(202).json({ runId: bridge.inject({ event, scenario }) });
  });

  function sendMedia(path, res, next) {
    res.sendFile(path, { root }, err => {
      if (!err) return;
      if (err.status !== 404) return next(err);
      res.sendFile('demo/' + path, { root }, fallbackError => {
        if (fallbackError) next(fallbackError);
      });
    });
  }

  const store = settingsStore(options?.directory);
  decisionRoutes(app, store, options);
  voiceRoutes(app, bridge, store, options);
  app.use('/api/v1', (_req, res) => error(res, 404, 'not_found', '接口不存在'));
  demoMediaRoutes(app, root, options?.demoDirectory);
  app.get('/assets/fans/:name', (req, res, next) => {
    const { name } = req.params;
    if (!/^[a-z0-9-]+\.jpg$/i.test(name)) return next();
    sendMedia('assets/fans/' + name, res, next);
  });
  app.get('/assets/:name', (req, res, next) => {
    const { name } = req.params;
    if (!/^[^/\\]+\.(?:jpe?g|png|webp|mp4|js)$/i.test(name)) return next();
    if (name.endsWith('.js')) return res.sendFile('assets/' + name, { root });
    sendMedia('assets/' + name, res, next);
  });
  app.get('/:name', (req, res, next) => {
    const { name } = req.params;
    if (frontend.has(name)) return res.sendFile(name, { root });
    if (!/^[^/\\.][^/\\]*\.mp4$/i.test(name)) return next();
    sendMedia(name, res, next);
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (!req.originalUrl.startsWith('/api/')) return res.sendStatus(err.status ?? 500);
    const status = err.status ?? 500;
    error(res, status, status === 400 ? 'invalid_json' : 'request_failed', status === 400 ? '请求内容无效' : '本机服务无法完成请求');
  });
  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const provider = new DouyinLiveProvider(process.env.DOUYINLIVE_URL, process.env.DOUYINLIVE_API_KEY);
  const bridge = new Bridge(provider);
  const port = Number(process.env.LIVESTUDIO_PORT ?? 8000);
  const server = createApp(bridge).listen(port, '127.0.0.1', () => {
    console.log('LiveStudio http://127.0.0.1:' + server.address().port + '/');
  });
  process.on('SIGTERM', () => { bridge.disconnect(false); server.closeAllConnections(); server.close(); });
}
