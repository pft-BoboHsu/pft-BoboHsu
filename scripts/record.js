async page => {
  const MODE = '__MODE__';
  const SECONDS = __SECONDS__;
  const FPS = __FPS__;
  const SCALE = __SCALE__;
  const OUT = '__OUT__';
  const browser = page.context().browser();
  if (!browser) throw new Error('playwright-cli session has no browser handle; open a non-persistent session');
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: SCALE });
  try {
    const p = await context.newPage();
    await p.goto('__URL__');
    await p.evaluate(() => window.ready);
    const stage = p.locator('#stage');
    const frames = Math.round(SECONDS * FPS);
    for (let i = 0; i < frames; i++) {
      await p.evaluate(([t, m]) => window.render(t, m), [i / FPS, MODE]);
      await stage.screenshot({ path: `${OUT}/f${String(i).padStart(4, '0')}.png` });
    }
    return `${MODE}: ${frames} frames`;
  } finally {
    await context.close();
  }
}
