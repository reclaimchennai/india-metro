/*
 * After `vite build`: give every city its own page, so links shared on social
 * media unfurl with that city's title, description and card, and write the
 * poster download page.
 *
 *   dist/<city>/index.html   the app shell with the city's meta tags
 *   dist/index.html          the shell with the all-India card
 *   dist/posters/index.html  every city's poster plus operator notice sheets
 *
 * Cards and posters themselves are rendered by scripts/poster.sh into public/.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../src/cities';
import { ORIGIN } from '../src/core/links';

const DIST = 'dist';
const shell = readFileSync(`${DIST}/index.html`, 'utf8');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

import { createHash } from 'node:crypto';
/** Image URL with a content hash, so social sites re-fetch a card when it changes. */
const versioned = (path: string) => {
  try { return `${path}?v=${createHash('sha1').update(readFileSync(`public${path}`)).digest('hex').slice(0, 10)}`; } catch { return path; }
};
const page = (o: { title: string; description: string; path: string; image: string }) => {
  o = { ...o, image: versioned(o.image) };
  const tags = [
    `<meta name="description" content="${esc(o.description)}" />`,
    `<link rel="canonical" href="${ORIGIN}${o.path}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="India Metro" />`,
    `<meta property="og:title" content="${esc(o.title)}" />`,
    `<meta property="og:description" content="${esc(o.description)}" />`,
    `<meta property="og:url" content="${ORIGIN}${o.path}" />`,
    `<meta property="og:image" content="${ORIGIN}${o.image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(o.title)}" />`,
    `<meta name="twitter:description" content="${esc(o.description)}" />`,
    `<meta name="twitter:image" content="${ORIGIN}${o.image}" />`,
  ].join('\n    ');
  return shell
    .replace(/<meta name="description"[^>]*\/>/, tags)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(o.title)}</title>`);
};

const cardFor = (id: string) => (existsSync(`public/share/${id}.png`) ? `/share/${id}.png` : '/share/india.png');
const nameOf = (c: (typeof CITIES)[number]) => c.name.en.replace(/ NCR$/, '');

writeFileSync(`${DIST}/index.html`, page({
  title: 'India Metro — maps, routes and fares for every metro in India',
  description: `Schematic and real-geography maps of ${CITIES.length} Indian metro systems (${CITIES.map(nameOf).join(', ')}), route planner, fares, which coach to board, live service updates.`,
  path: '/',
  image: '/share/india.png',
}));

for (const c of CITIES) {
  mkdirSync(`${DIST}/${c.id}`, { recursive: true });
  writeFileSync(`${DIST}/${c.id}/index.html`, page({
    title: `${nameOf(c)} Metro map, routes and fares — India Metro`,
    description: `${c.linesCount} lines, ${c.stationsCount} stations. ${nameOf(c)} Metro (${c.agency}) as a schematic and a real-geography map, with routes, fares, which coach to board and live service updates.`,
    path: `/${c.id}`,
    image: cardFor(c.id),
  }));
}

// ── the animated all-India grid gets a page of its own ──
mkdirSync(`${DIST}/posters/india-grid`, { recursive: true });
writeFileSync(`${DIST}/posters/india-grid/index.html`, page({
  title: "India's metros, as drawn and as built — India Metro",
  description: `${CITIES.length} metro systems, each schematic diagram morphing into its real geography. By @reclaimchennai.`,
  path: '/posters/india-grid/',
  image: existsSync('public/posters/india-grid.png') ? '/posters/india-grid.png' : '/share/india.png',
}));

// ── poster download page ──
const posters: { href: string; title: string; sub: string; city: string; extra?: string }[] = CITIES.filter((c) => existsSync(`public/posters/${c.id}-map.png`)).map((c) => ({
  href: `/posters/${c.id}-map.png`, title: `${nameOf(c)} Metro`, sub: 'Network map · A-series, 4800 × 6788 px', city: c.id,
}));
if (existsSync('public/posters/india-grid.png')) {
  posters.unshift({ href: '/posters/india-grid.png', title: "India's metros, as drawn and as built", sub: `${CITIES.length} systems, schematic and real geography`, city: '',
    extra: `<a href="/posters/india-grid/">Watch it move</a>${existsSync('public/posters/india-grid.mp4') ? '<a href="/posters/india-grid.mp4" download>Download video</a>' : ''}` });
}
if (existsSync('public/posters/chennai-atlas-light.png')) {
  posters.unshift({ href: '/posters/chennai-atlas-light.png', title: 'Chennai Metro · சென்னை மெட்ரோ (light)', sub: 'Bilingual map with parking, step-free access and MTC bus links', city: 'chennai' });
}
if (existsSync('public/posters/chennai-rail.png')) {
  posters.unshift({ href: '/posters/chennai-rail.png', title: 'Chennai Metro and Rail · சென்னை மெட்ரோ, ரயில்', sub: 'Metro, MRTS and suburban lines on one bilingual map', city: 'chennai' });
}
if (existsSync('public/posters/chennai-atlas.png')) {
  posters.unshift({ href: '/posters/chennai-atlas.png', title: 'Chennai Metro · சென்னை மெட்ரோ', sub: 'Bilingual map with parking, step-free access and MTC bus links', city: 'chennai' });
}
if (existsSync('public/posters/delhi-closures.png')) {
  posters.push({ href: '/posters/delhi-closures.png', title: 'Delhi Metro closures', sub: 'DMRC service update, 9–10 October 2026', city: 'delhi' });
}
mkdirSync(`${DIST}/posters`, { recursive: true });
writeFileSync(`${DIST}/posters/index.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Metro posters — India Metro</title>
<meta name="description" content="Print-ready network maps for every Indian metro system, free to download." />
<meta property="og:title" content="Metro posters — India Metro" />
<meta property="og:image" content="${ORIGIN}/share/india.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;600;800&display=swap" rel="stylesheet" />
<style>
  :root { --paper: #f4f2ec; --ink: #17181a; --soft: #6d6f75; --card: #fff; --line: rgba(23,24,26,.12); }
  @media (prefers-color-scheme: dark) { :root { --paper: #0d0f12; --ink: #ecebe6; --soft: #a8aab0; --card: #16191d; --line: rgba(236,235,230,.14); } }
  * { box-sizing: border-box; margin: 0; }
  body { font-family: 'Schibsted Grotesk', system-ui, sans-serif; background: var(--paper); color: var(--ink); padding: 32px 16px 48px; }
  main { max-width: 1080px; margin: 0 auto; }
  h1 { font-size: clamp(28px, 6vw, 44px); font-weight: 800; letter-spacing: -.02em; }
  p.lead { color: var(--soft); margin-top: 8px; font-size: 17px; line-height: 1.45; }
  a.back { color: var(--soft); text-decoration: none; font-weight: 600; font-size: 15px; display: inline-block; margin-bottom: 18px; }
  ul { list-style: none; padding: 0; margin-top: 28px; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 18px; }
  li { background: var(--card); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
  li img { display: block; width: 100%; aspect-ratio: 2400 / 3394; object-fit: contain; background: #fff; }
  li div { padding: 12px 14px 14px; }
  li b { display: block; font-size: 18px; }
  li span { display: block; color: var(--soft); font-size: 14px; margin-top: 2px; }
  li nav { display: flex; gap: 14px; margin-top: 10px; font-size: 15px; font-weight: 700; }
  li nav a { color: var(--ink); }
</style>
</head>
<body>
<main>
  <a class="back" href="/"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg> India Metro</a>
  <h1>Metro posters</h1>
  <p class="lead">Print-ready maps drawn by the same code as the app: every line, every station in English and the local language, lines under construction with their expected opening, rivers and landmarks. Free to download and share.</p>
  <ul>
${posters.map((p) => `    <li>
      <a href="${p.href}"><img src="${p.href}" alt="${esc(p.title)}" loading="lazy" /></a>
      <div><b>${esc(p.title)}</b><span>${esc(p.sub)}</span>
        <nav><a href="${p.href}" download>Download PNG</a>${p.city ? `<a href="/${p.city}">Open map</a>` : ''}${p.extra ?? ''}</nav></div>
    </li>`).join('\n')}
  </ul>
</main>
</body>
</html>
`);

console.log(`pages: / + ${CITIES.length} cities + /posters (${posters.length} posters)`);
