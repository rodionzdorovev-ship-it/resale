// usage: node rframes.js test outdir F1 F2 ...   |  node rframes.js full outdir worker nworkers
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [mode, out, ...rest] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--disable-gpu-vsync', '--font-render-hinting=none'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await p.goto('http://127.0.0.1:8765/index.html');
  const info = await p.evaluate(() => window.__init());
  const shot = async (F, name) => { await p.evaluate(f => window.__render(f), F); await p.screenshot({ path: name, type: 'png', animations: 'disabled', caret: 'hide' }); };
  if (mode === 'test') {
    for (const f of rest) { await shot(parseFloat(f), `${out}/t_${parseFloat(f).toFixed(2)}.png`); }
  } else {
    const w = parseInt(rest[0]), n = parseInt(rest[1]);
    const total = Math.round(info.F_END * info.FPS);
    const t0 = Date.now();
    for (let i = w; i < total; i += n) {
      const fn = `${out}/f_${String(i).padStart(5, '0')}.png`;
      if (fs.existsSync(fn)) continue;
      await shot(i / info.FPS, fn);
      if (i % 200 === w) console.log(`w${w} frame ${i}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  }
  console.log('done', JSON.stringify(info));
  await b.close();
})();
