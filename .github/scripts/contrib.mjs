import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const login = process.env.LOGIN ?? process.env.GITHUB_REPOSITORY_OWNER;
const outDir = process.argv[2] ?? 'dist';
const token = process.env.GITHUB_TOKEN;
if (!login || !token) throw new Error('LOGIN (or GITHUB_REPOSITORY_OWNER) and GITHUB_TOKEN are required');

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    query: 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{weekday contributionLevel}}}}}}',
    variables: { login },
  }),
});
const json = await res.json();
const weeks = json.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
if (!weeks) throw new Error(`GraphQL failed: ${JSON.stringify(json.errors ?? json)}`);

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const sprite = readFileSync(new URL('../../assets/contrib/sprite.webp', import.meta.url)).toString('base64');

const CELL = 11, STEP = 14, PAD = 24, TOP = 78;
const W = PAD * 2 + weeks.length * STEP - (STEP - CELL);
const H = TOP + 7 * STEP + 20;
const SPRITE_H = 72, SPRITE_W = Math.round(SPRITE_H * 226 / 180);
const LOOP = 13, DASH_START = 0.4, DASH_END = 7.6;
const spriteFrom = -SPRITE_W - 30, spriteTo = W + 30;
const SWORD_TIP = SPRITE_W * 0.9;
const hitTime = (x) => DASH_START + ((x - SWORD_TIP - spriteFrom) / (spriteTo - spriteFrom)) * (DASH_END - DASH_START);
const pct = (t) => `${((t / LOOP) * 100).toFixed(3)}%`;

const THEMES = {
  light: { empty: '#ebeef2', levels: ['#c4e6fb', '#86c8f2', '#3f9fe0', '#1d6cc0'], ripple: '#3fa9f5', ghost: '#9ccff5', trail: '#5fbcf5' },
  dark: { empty: '#161b22', levels: ['#0f3554', '#155d93', '#2a8bd6', '#79cbff'], ripple: '#6fd3ff', ghost: '#5fbfff', trail: '#6fd3ff' },
};

function render(theme) {
  const t = THEMES[theme];
  const cells = [];
  const ripples = [];
  weeks.forEach((week, c) => {
    const x = PAD + c * STEP;
    const delay = hitTime(x + CELL / 2).toFixed(3);
    for (const day of week.contributionDays) {
      const y = TOP + day.weekday * STEP;
      const lv = LEVEL[day.contributionLevel] ?? 0;
      if (!lv) {
        cells.push(`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${t.empty}"/>`);
        continue;
      }
      cells.push(`<rect class="c" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${t.levels[lv - 1]}"/>`);
      ripples.push(`<circle class="r" style="animation-delay:${delay}s" cx="${x + CELL / 2}" cy="${y + CELL / 2}" r="${6 + lv * 2}" stroke-width="${1 + lv * 0.4}"/>`);
    }
  });

  const ghosts = [0.07, 0.14, 0.21]
    .map((lag, i) => `<use class="s" style="animation-delay:${-lag}s;opacity:${[0.45, 0.28, 0.14][i]}" href="#sp" xlink:href="#sp" filter="url(#tint)"/>`)
    .reverse()
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<image id="sp" width="${SPRITE_W}" height="${SPRITE_H}" y="${TOP - SPRITE_H + 4}" xlink:href="data:image/webp;base64,${sprite}"/>
<filter id="tint" color-interpolation-filters="sRGB"><feFlood flood-color="${t.ghost}"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<linearGradient id="tr" x1="0" x2="1"><stop offset="0" stop-color="${t.trail}" stop-opacity="0"/><stop offset="1" stop-color="${t.trail}" stop-opacity=".9"/></linearGradient>
</defs>
<style>
.c{transform-box:fill-box;transform-origin:center;animation:hit ${LOOP}s linear infinite both}
@keyframes hit{0%{transform:scale(1);opacity:1}1%{transform:scale(1.6);opacity:1}3.5%{transform:scale(.2);opacity:0}${pct(4.2)}{transform:scale(.2);opacity:0}${pct(4.8)}{transform:scale(1.15);opacity:1}${pct(5.1)},100%{transform:scale(1);opacity:1}}
.r{fill:none;stroke:${t.ripple};transform-box:fill-box;transform-origin:center;opacity:0;animation:rip ${LOOP}s ease-out infinite both}
@keyframes rip{0%{transform:scale(.2);opacity:.95}5%{transform:scale(1);opacity:0}100%{opacity:0}}
.s{animation:dash ${LOOP}s cubic-bezier(.45,.05,.55,.95) infinite both}
@keyframes dash{0%,${pct(DASH_START)}{transform:translateX(${spriteFrom}px)}${pct(DASH_END)},100%{transform:translateX(${spriteTo}px)}}
.t{animation:trail ${LOOP}s linear infinite both}
@keyframes trail{0%,${pct(DASH_START)}{transform:translateX(${spriteFrom - 260 + SWORD_TIP}px);opacity:1}${pct(DASH_END)}{transform:translateX(${spriteTo - 260 + SWORD_TIP}px);opacity:1}${pct(DASH_END + 0.4)},100%{transform:translateX(${spriteTo - 260 + SWORD_TIP}px);opacity:0}}
@media (prefers-reduced-motion:reduce){.c,.r,.s,.t{animation:none}.s,.t{display:none}}
</style>
${cells.join('\n')}
${ripples.join('\n')}
<rect class="t" x="0" y="${TOP - 5}" width="260" height="2" rx="1" fill="url(#tr)"/>
${ghosts}
<use class="s" href="#sp" xlink:href="#sp"/>
</svg>
`;
}

mkdirSync(outDir, { recursive: true });
for (const theme of Object.keys(THEMES)) writeFileSync(`${outDir}/contrib-${theme}.svg`, render(theme));
console.log(`wrote ${outDir}/contrib-{light,dark}.svg (${weeks.length} weeks)`);
