async page => {
  const browser = page.context().browser();
  if (!browser) throw new Error('no browser');
  const ctx = await browser.newContext({ viewport: { width: 1240, height: 840 }, deviceScaleFactor: 2 });
  let count = 0;
  try {
    const p = await ctx.newPage();
    for (const name of ['story', 'talents', 'constellation']) {
      for (const [suffix, query] of [['', ''], ['-m', '?mobile']]) {
        await p.goto(`__BASE__/panels/${name}.html${query}`);
        await p.evaluate(() => window.ready);
        await p.locator('#panel').screenshot({ path: `__OUT__/${name}${suffix}.png`, omitBackground: true });
        count += 1;
      }
    }
  } finally {
    await ctx.close();
  }
  return `panels: ${count}`;
}
