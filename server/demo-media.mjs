import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

const videoFile = /^(?!\.)[^/\\]+\.(?:mp4|webm|mov|m4v)$/i;
const coverFile = /^(?!\.)[^/\\]+\.jpg$/i;

async function ifPresent(operation) {
  try { return await operation; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export function demoMediaRoutes(app, root, directory = join(root, 'demo')) {
  async function catalog() {
    const entries = await ifPresent(readdir(directory, { withFileTypes: true })) ?? [];
    const files = entries.filter(entry => entry.isFile() && videoFile.test(entry.name))
      .map(entry => entry.name).sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
    const items = await Promise.all(files.map(async file => {
      const name = file.slice(0, -extname(file).length);
      const coverFile = name + '.jpg';
      const [video, cover] = await Promise.all([
        ifPresent(stat(join(directory, file))), ifPresent(stat(join(directory, 'assets', coverFile)))
      ]);
      if (!video?.size) return;
      const url = '/demo/' + encodeURIComponent(file) + '?v=' + video.size + '-' + Math.trunc(video.mtimeMs);
      const poster = cover?.isFile() && cover.mtimeMs >= video.mtimeMs
        ? '/demo/assets/' + encodeURIComponent(coverFile) + '?v=' + Math.trunc(cover.mtimeMs) : null;
      return { file, name, url, poster };
    }));
    // Rule bindings use clip names. Keep files with the same stem individually selectable.
    const used = new Set();
    return items.filter(Boolean).map(({ file, name, url, poster }) => {
      let label = name;
      if (used.has(label)) label = file;
      for (let i = 2; used.has(label); i++) label = file + ' (' + i + ')';
      used.add(label);
      return { name: label, url, poster };
    });
  }

  app.get(['/', '/index.html'], async (_req, res) => {
    const [template, items] = await Promise.all([readFile(join(root, 'index.html'), 'utf8'), catalog()]);
    const json = JSON.stringify(items).replaceAll('<', '\\u003c');
    res.set('Cache-Control', 'no-store').type('html').send(template.replace(
      '<script id="demo-catalog" type="application/json">null</script>',
      () => '<script id="demo-catalog" type="application/json">' + json + '</script>'));
  });
  app.get('/demo/:file', (req, res, next) => {
    if (!videoFile.test(req.params.file)) return next();
    res.sendFile(req.params.file, { root: directory });
  });
  app.get('/demo/assets/:file', (req, res, next) => {
    if (!coverFile.test(req.params.file)) return next();
    res.sendFile(req.params.file, { root: join(directory, 'assets') });
  });
}
