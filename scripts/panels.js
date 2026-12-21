async page => {
  const browser = page.context().browser();
  if (!browser) throw new Error('no browser');
  const ctx = await browser.newContext({ viewport: { width: 1240, height: 840 }, deviceScaleFactor: 2 });
  try {
    const p = await ctx.newPage();
    for (const name of ['story', 'talents', 'constellation']) {
      await p.goto(`__BASE__/panels/${name}.html`);
      await p.evaluate(() => window.ready);
      await p.locator('#panel').screenshot({ path: `__OUT__/${name}.png`, omitBackground: true });
    }
  } finally {
    await ctx.close();
  }
  return 'panels: 3';
}
