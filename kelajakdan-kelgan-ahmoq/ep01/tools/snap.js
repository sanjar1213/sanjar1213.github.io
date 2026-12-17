// usage: node tools/snap.js <mode> <outdir> t1 t2 ...   (renders frames at times t via window.renderAt)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
function serve(port) {
  return http.createServer((q, s) => {
    const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
    if (!p.startsWith(ROOT) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p));
  }).listen(port);
}
async function openPage(port, mode) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on('console', (m) => { if (!/GPU stall|GL Driver/.test(m.text())) console.log('[page]', m.text()); });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto(`http://localhost:${port}/index.html?mode=${mode}`);
  await p.waitForFunction('window.ready === true', null, { timeout: 120000 });
  return { b, p };
}
async function grab(p, t, q = 0.92) {
  const data = await p.evaluate(([t, q]) => window.renderAt(t).toDataURL('image/jpeg', q), [t, q]);
  return Buffer.from(data.split(',')[1], 'base64');
}
module.exports = { serve, openPage, grab };
if (require.main === module) {
  (async () => {
    const [mode, outdir, ...ts] = process.argv.slice(2);
    fs.mkdirSync(outdir, { recursive: true });
    const port = 8200 + Math.floor(Math.random() * 500);
    const srv = serve(port); const { b, p } = await openPage(port, mode);
    for (const t of ts) { const t0 = Date.now(); fs.writeFileSync(path.join(outdir, `t${(+t).toFixed(2).padStart(7, '0')}.jpg`), await grab(p, +t)); console.log('t', t, Date.now() - t0, 'ms'); }
    await b.close(); srv.close();
  })();
}
