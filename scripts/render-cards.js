async page => {
  const BASE = '__BASE__';
  const OUT = '__OUT__';
  const IDS = __IDS__;
  const browser = page.context().browser();
  if (!browser) throw new Error('playwright-cli session has no browser handle; open a non-persistent session');
  const context = await browser.newContext({ viewport: { width: 600, height: 500 }, deviceScaleFactor: 2 });
  try {
    const p = await context.newPage();
    for (const id of IDS) {
      const isButton = id.startsWith('button-');
      const q = isButton ? `button=${id.slice(7)}` : `id=${id}`;
      await p.goto(`${BASE}/cards/card.html?${q}`);
      await p.evaluate(() => window.ready);
      const target = p.locator(isButton ? '#btn' : '#card');
      const name = isButton ? `wish-${id.slice(7)}` : id;
      await target.screenshot({ path: `${OUT}/${name}.png`, omitBackground: true });
    }
    return `cards: ${IDS.length}`;
  } finally {
    await context.close();
  }
}
