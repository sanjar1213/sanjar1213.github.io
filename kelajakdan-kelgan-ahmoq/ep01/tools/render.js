// usage: node tools/render.js <workers> [from] [to]   -> frames/f00000.jpg ... (resumable: skips existing)
const { serve, openPage, grab } = require('./snap.js');
const fs = require('fs'), path = require('path');
const FPS = 30, N = 3600;
const out = path.join(__dirname, '..', 'frames'); fs.mkdirSync(out, { recursive: true });
const workers = +(process.argv[2] || 3), from = +(process.argv[3] || 0), to = +(process.argv[4] || N);
const file = (i) => path.join(out, `f${String(i).padStart(5, '0')}.jpg`);
(async () => {
  const port = 9300 + Math.floor(Math.random() * 300), srv = serve(port);
  const t0 = Date.now(); let done = 0;
  await Promise.all([...Array(workers)].map(async (_, w) => {
    const { b, p } = await openPage(port, 'main');
    for (let i = from + w; i < to; i += workers) {
      if (fs.existsSync(file(i))) continue;
      const buf = await grab(p, i / FPS, 0.93);
      fs.writeFileSync(file(i) + '.tmp', buf); fs.renameSync(file(i) + '.tmp', file(i));
      if (++done % 50 === 0) console.log(`${done} frames, ${((Date.now() - t0) / done / 1000).toFixed(2)} s/frame avg, last ${i}`);
    }
    await b.close();
  }));
  srv.close(); console.log('DONE', done, 'frames in', ((Date.now() - t0) / 60000).toFixed(1), 'min');
})();
