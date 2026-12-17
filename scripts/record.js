async page => {
  const MODE = '__MODE__';
  const SECONDS = __SECONDS__;
  const FPS = __FPS__;
  const OUT = '__OUT__';
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('__URL__');
  await page.evaluate(() => window.ready);
  const stage = page.locator('#stage');
  const frames = Math.round(SECONDS * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(([t, m]) => window.render(t, m), [i / FPS, MODE]);
    await stage.screenshot({ path: `${OUT}/f${String(i).padStart(4, '0')}.png` });
  }
  return `${MODE}: ${frames} frames`;
}
