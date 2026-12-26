import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function matchField(html, pattern, name) {
  const match = html.match(pattern);
  if (!match) throw new Error(`Missing ${name} in Insights card`);
  return match;
}

async function updateHome(prefix, label, readLabel) {
  const listing = await readFile(join(prefix, 'insights/index.html'), 'utf8');
  const cards = [...listing.matchAll(/<article class="insights-feature-card(?: [^"]*)?">([\s\S]*?)<\/article>/g)];
  const [latest] = cards.map(([, card]) => ({
    card,
    date: matchField(card, /<time datetime="(\d{4}-\d{2}-\d{2})"/, 'publication date')[1],
  })).sort((first, second) => second.date.localeCompare(first.date));
  if (!latest) throw new Error(`No Insights cards found for ${prefix || 'English'}`);

  const [, url, title] = matchField(latest.card, /<h2[^>]*><a href="([^"]+)">([^<]+)<\/a><\/h2>/, 'article link');
  const cover = latest.card.match(/<img src="([^"]+)" alt="([^"]*)"/);
  const [, minutes] = matchField(latest.card, /<\/time>\s*·\s*(\d+) min/, 'reading time');
  const article = await readFile(join(url.slice(1), 'index.html'), 'utf8');
  const [, description] = matchField(article, /<meta name="description" content="([^"]+)"/, 'article description');

  const home = join(prefix, 'index.html');
  const html = await readFile(home, 'utf8');
  const featured = /<article class="insights-materials__featured">[\s\S]*?<\/article>/g;
  if ([...html.matchAll(featured)].length !== 1) throw new Error(`Expected one featured card in ${home}`);

  const updated = html.replace(featured, card => card
    .replace(/(<a class="insights-materials__featured-image")(?: hidden)?/, (_, opening) => cover ? opening : `${opening} hidden`)
    .replace(/(<div class="insights-materials__featured-copy")(?: style="grid-column: 1 \/ -1")?/, (_, opening) => cover ? opening : `${opening} style="grid-column: 1 / -1"`)
    .replaceAll(/href="[^"]+"/g, () => `href="${url}"`)
    .replace(/aria-label="[^"]*"/, () => `aria-label="${readLabel} ${title.replaceAll('"', '&quot;')}"`)
    .replace(/<img src="[^"]*" alt="[^"]*"/, (original) => cover ? `<img src="${cover[1]}" alt="${cover[2]}"` : original)
    .replace(/(<p class="insights-materials__eyebrow">)[^<]+/, (_, opening) => `${opening}${label(minutes)}`)
    .replace(/(<h3><a[^>]*>)[^<]+/, (_, opening) => opening + title)
    .replace(/<p>[^<]*<\/p>/, () => `<p>${/[.!?]$/.test(description) ? description : description + '.'}</p>`));
  await writeFile(home, updated);
}

await Promise.all([
  updateHome('', minutes => `LATEST INSIGHT · ${minutes} MIN READ`, 'Read'),
  updateHome('pt-br', minutes => `REFLEXÃO EM DESTAQUE · ${minutes} MIN DE LEITURA`, 'Leia'),
]);
