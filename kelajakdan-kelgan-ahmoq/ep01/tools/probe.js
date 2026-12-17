// usage: node tools/probe.js t1 t2 ...  -> framing numbers per real time
const { serve, openPage } = require('./snap.js');
(async () => {
  const ts = process.argv.slice(2).map(Number);
  const port = 8800 + Math.floor(Math.random() * 400), srv = serve(port);
  const { b, p } = await openPage(port, 'main');
  for (const t of ts) console.log(String(t).padStart(6), JSON.stringify(await p.evaluate((t) => window.probe(t), t)));
  await b.close(); srv.close();
})();
