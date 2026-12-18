import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const write = (p, s) => writeFileSync(new URL(p, ROOT), s);

const repo = process.env.GITHUB_REPOSITORY;
const RAW = `https://raw.githubusercontent.com/${repo}/main`;
const NEW_ISSUE = (n) => `https://github.com/${repo}/issues/new?title=${encodeURIComponent(`wish: ${n}`)}&body=${encodeURIComponent('Just submit this issue. A bot will reply with your results in about a minute.')}`;
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const TITLE_RE = /^\s*wish:\s*(1|10)\s*$/i;
const MAX_RECENT = 8;
const OUT = 'wish-out';

// Every run processes all open wish issues: GitHub cancels queued runs beyond one per concurrency group.
const issues = JSON.parse(read('wish-issues.json'))
  .filter((i) => /^\s*wish:/i.test(i.title))
  .sort((a, b) => a.number - b.number);

const { rates, pity5, dailyPulls, items } = JSON.parse(read('data/items.json'));
const state = JSON.parse(read('data/state.json'));
const today = new Date().toISOString().slice(0, 10);
const byRarity = (r) => items.filter((i) => i.rarity === r);
const pick = (r) => { const pool = byRarity(r); return pool[randomInt(pool.length)]; };
const again = `Wish again: [×1](${NEW_ISSUE(1)}) · [×10](${NEW_ISSUE(10)})`;
const cardImg = (i) => `<img src="${RAW}/assets/cards/${i.id}.png" width="112" alt="${i.rarity}★ ${i.name}"/>`;

const replies = [];
let changed = false;

for (const issue of issues) {
  const login = issue.author?.login ?? '';
  if (issue.author?.is_bot || !LOGIN_RE.test(login)) {
    replies.push({ number: issue.number, body: 'Wishes are only granted to human Travelers.' });
    continue;
  }
  const match = TITLE_RE.exec(issue.title);
  if (!match) {
    replies.push({ number: issue.number, body: `Use the title \`wish: 1\` or \`wish: 10\`.\n\n${again}\n` });
    continue;
  }
  const count = Number(match[1]);
  const prev = state.users[login] ?? { pity: 0, day: today, pulls: 0 };
  const usedToday = prev.day === today ? prev.pulls ?? 0 : 0;
  if (usedToday + count > dailyPulls) {
    replies.push({ number: issue.number, body: `Only ${dailyPulls - usedToday} of your ${dailyPulls} daily pulls are left (resets at 00:00 UTC).\n\n${again}\n` });
    continue;
  }

  let pity = prev.pity;
  const rarities = [];
  for (let i = 0; i < count; i++) {
    pity += 1;
    const roll = randomInt(1_000_000) / 1_000_000;
    let r = 3;
    if (pity >= pity5 || roll < rates['5']) r = 5;
    else if (roll < rates['5'] + rates['4']) r = 4;
    if (r === 5) pity = 0;
    rarities.push(r);
  }
  if (count === 10 && !rarities.some((r) => r >= 4)) rarities[rarities.length - 1] = 4;
  const results = rarities.map(pick);
  const best = Math.max(...rarities);
  const got5 = rarities.filter((r) => r === 5).length;

  state.users[login] = { pity, day: today, pulls: usedToday + count };
  state.totalPulls += count;
  state.total5 += got5;
  state.recent = [{ login, count, best, at: new Date().toISOString() }, ...state.recent].slice(0, MAX_RECENT);
  changed = true;

  const rows = [];
  for (let i = 0; i < results.length; i += 5) rows.push(results.slice(i, i + 5).map(cardImg).join(' '));
  const headline = got5
    ? '✦ **A golden star fell!** You pulled the 5★ character **Bobo**.'
    : best === 4 ? '✦ A purple glow — you got a 4★.' : '✦ The wish settles in soft blue light.';
  replies.push({
    number: issue.number,
    body: [
      headline,
      '',
      got5 ? `<img src="${RAW}/assets/wish-comment.webp" width="640" alt="5-star wish animation"/>\n` : '',
      `<p>\n${rows.join('<br/>\n')}\n</p>`,
      '',
      `Pulls since your last 5★: **${pity} / ${pity5}** · Pulls left today: **${dailyPulls - usedToday - count} / ${dailyPulls}**`,
      '',
      again,
      '',
    ].join('\n'),
  });
}

if (changed) {
  const recentRows = state.recent
    .map((w) => `| [${w.login}](https://github.com/${w.login}) | ×${w.count} | ${'★'.repeat(w.best)} |`)
    .join('\n');
  const section = [
    '<!-- WISH:START -->',
    `<p align="center"><sub>Total pulls: <b>${state.totalPulls}</b> · 5★ pulled: <b>${state.total5}</b></sub></p>`,
    '',
    '<div align="center">',
    '',
    '| Traveler | Wish | Best |',
    '|:--|:-:|:-:|',
    recentRows,
    '',
    '</div>',
    '<!-- WISH:END -->',
  ].join('\n');
  const readme = read('README.md');
  if (!/<!-- WISH:START -->[\s\S]*?<!-- WISH:END -->/.test(readme)) throw new Error('README is missing the WISH markers');
  write('README.md', readme.replace(/<!-- WISH:START -->[\s\S]*?<!-- WISH:END -->/, () => section));
  write('data/state.json', `${JSON.stringify(state, null, 2)}\n`);
}

mkdirSync(new URL(`${OUT}/`, ROOT), { recursive: true });
for (const r of replies) write(`${OUT}/${r.number}.md`, r.body);
write(`${OUT}/changed`, changed ? 'true' : 'false');
