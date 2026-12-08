import { CATEGORIES, DIETARY_TAGS, type ImportedRecipeDraft, type RecipeSection } from '../shared/types';

const MAX_HTML_BYTES = 2_000_000;

export function assertSafeExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Bitte eine gültige URL angeben (mit https://).');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Nur http- und https-Links werden unterstützt.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw new Error('Lokale oder private Adressen sind nicht erlaubt.');
  }
  return parsed;
}

async function readLimitedText(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total > maxBytes ? total - (total - maxBytes) : total);
  let offset = 0;
  for (const chunk of chunks) {
    const len = Math.min(chunk.byteLength, merged.byteLength - offset);
    if (len <= 0) break;
    merged.set(chunk.subarray(0, len), offset);
    offset += len;
  }
  return new TextDecoder().decode(merged);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&auml;/g, 'ä')
    .replace(/&ouml;/g, 'ö')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseIsoDurationMinutes(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  if (typeof val !== 'string') return null;
  const s = val.trim().toUpperCase();
  const iso = s.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (iso) {
    const days = Number(iso[1] || 0);
    const hours = Number(iso[2] || 0);
    const mins = Number(iso[3] || 0);
    const secs = Number(iso[4] || 0);
    const total = days * 1440 + hours * 60 + mins + Math.round(secs / 60);
    return total > 0 ? total : null;
  }
  const plainMin = s.match(/(\d+)\s*(?:MIN|M)/);
  return plainMin ? Number(plainMin[1]) : null;
}

function parseServings(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  const text = Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
  const m = text.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const num = Number(m[1].replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? num : null;
}

function extractImageUrl(img: unknown, baseUrl: URL): string | null {
  let raw: string | null = null;
  if (typeof img === 'string') {
    raw = img;
  } else if (Array.isArray(img)) {
    for (const item of img) {
      const found = extractImageUrl(item, baseUrl);
      if (found) return found;
    }
  } else if (img && typeof img === 'object') {
    const rec = img as Record<string, unknown>;
    if (typeof rec.url === 'string') raw = rec.url;
    else if (typeof rec.contentUrl === 'string') raw = rec.contentUrl;
  }
  if (!raw) return null;
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return null;
  }
}

function isRecipeNode(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== 'object') return false;
  const t = (node as Record<string, unknown>)['@type'];
  if (typeof t === 'string') return t.toLowerCase().includes('recipe');
  if (Array.isArray(t)) return t.some((x) => typeof x === 'string' && x.toLowerCase().includes('recipe'));
  return false;
}

function findRecipeJsonLd(html: string): Record<string, unknown> | null {
  const scriptRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scriptRe)) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length) {
        const cur = queue.shift();
        if (!cur || typeof cur !== 'object') continue;
        if (isRecipeNode(cur)) return cur;
        const graph = (cur as Record<string, unknown>)['@graph'];
        if (Array.isArray(graph)) queue.push(...graph);
        const mainEntity = (cur as Record<string, unknown>).mainEntity;
        if (mainEntity) queue.push(mainEntity);
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function parseInstructions(raw: unknown): RecipeSection[] {
  if (!raw) return [];
  if (typeof raw === 'string') {
    const lines = raw
      .split(/\r?\n+/)
      .map((l) => decodeHtmlEntities(l).replace(/^\d+\s*[:.)]\s*/, '').trim())
      .filter(Boolean);
    return lines.length ? [{ title: '', items: lines }] : [];
  }
  if (!Array.isArray(raw)) {
    return parseInstructions([raw]);
  }

  const sections: RecipeSection[] = [];
  const defaultSection: RecipeSection = { title: '', items: [] };

  for (const entry of raw) {
    if (typeof entry === 'string') {
      const text = decodeHtmlEntities(entry).replace(/^\d+\s*[:.)]\s*/, '').trim();
      if (text) defaultSection.items.push(text);
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const type = String(obj['@type'] || '').toLowerCase();
      if (type.includes('howtosection') && Array.isArray(obj.itemListElement)) {
        const title = decodeHtmlEntities(String(obj.name || '')).replace(/:$/, '').trim();
        const items: string[] = [];
        for (const sub of obj.itemListElement) {
          if (typeof sub === 'string') {
            const t = decodeHtmlEntities(sub).trim();
            if (t) items.push(t);
          } else if (sub && typeof sub === 'object') {
            const subText = decodeHtmlEntities(
              String((sub as Record<string, unknown>).text || (sub as Record<string, unknown>).name || '')
            ).trim();
            if (subText) items.push(subText);
          }
        }
        if (items.length) sections.push({ title, items });
      } else {
        const text = decodeHtmlEntities(String(obj.text || obj.name || ''))
          .replace(/^\d+\s*[:.)]\s*/, '')
          .trim();
        if (text) defaultSection.items.push(text);
      }
    }
  }

  if (defaultSection.items.length) {
    sections.unshift(defaultSection);
  }
  return sections;
}

function inferMetadataFromText(corpus: string) {
  const lower = corpus.toLowerCase();
  const categories: string[] = [];
  const dietary: string[] = [];
  let method: string | null = null;

  const catHints: Array<[string, RegExp]> = [
    ['Kuchen', /\b(kuchen|torte|muffin|tarte|biskuit|gebäck|plätzchen|brownie|hefeteig|schnecken)\b/],
    ['Frühstück', /\b(frühstück|porridge|pancake|pfannkuchen|brunch|müsli|waffel)\b/],
    ['Nachtisch', /\b(nachtisch|dessert|pudding|tiramisu|eis|mousse|crumble|baklava)\b/],
    ['Snack', /\b(snack|fingerfood|dip|hummus|häppchen|knabber)\b/],
    ['Beilage', /\b(beilage|salat|brot|brötchen|soße|sauce)\b/],
    ['Getränk', /\b(getränk|cocktail|smoothie|drink|limonade|punsch|latte|shake)\b/],
    ['Abendessen', /\b(abendessen|hauptgericht|pasta|ramen|curry|suppe|eintopf|auflauf|pfanne|tajine|risotto)\b/],
  ];
  for (const [cat, re] of catHints) {
    if (re.test(lower) && (CATEGORIES as readonly string[]).includes(cat)) {
      categories.push(cat);
    }
  }

  const dietHints: Array<[string, RegExp]> = [
    ['Vegan', /\bvegan\b/],
    ['Vegetarisch', /\bvegetarisch\b/],
    ['Milchfrei', /\b(milchfrei|laktosefrei|dairy[- ]?free)\b/],
    ['Scharf', /\b(scharf|chili|harissa|spicy|jalapeño)\b/],
    ['Alkoholhaltig', /\b(rotwein|weißwein|rum|likör|amaretto|alkohol|prosecco|sekt)\b/],
  ];
  for (const [tag, re] of dietHints) {
    if (re.test(lower) && (DIETARY_TAGS as readonly string[]).includes(tag)) {
      dietary.push(tag);
    }
  }

  if (/\b(backofen|backen|umlauft|umluft|ober-?\/?unterhitze|springform|backblech)\b/.test(lower)) {
    method = 'Backen';
  } else if (/\b(kochen|köcheln|anbraten|pfanne|kochtopf|brühe)\b/.test(lower)) {
    method = 'Kochen';
  } else {
    method = 'Zubereiten';
  }

  return { categories, dietary, method };
}

function formatNutrition(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const n = raw as Record<string, unknown>;
  const map: Array<[string, string]> = [
    ['calories', 'Kalorien'],
    ['proteinContent', 'Eiweiß'],
    ['carbohydrateContent', 'Kohlenhydrate'],
    ['fatContent', 'Fett'],
    ['sugarContent', 'Zucker'],
    ['fiberContent', 'Ballaststoffe'],
    ['sodiumContent', 'Salz/Natrium'],
  ];
  const lines: string[] = [];
  for (const [k, label] of map) {
    if (typeof n[k] === 'string' && n[k].trim()) {
      lines.push(`${label}: ${decodeHtmlEntities(n[k])}`);
    }
  }
  return lines.join('\n');
}

export async function importRecipeFromUrl(rawUrl: string): Promise<ImportedRecipeDraft> {
  const url = assertSafeExternalUrl(rawUrl);

  const res = await fetch(url.toString(), {
    headers: {
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'de-DE,de;q=0.9,en;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Die Seite konnte nicht geladen werden (HTTP ${res.status}).`);
  }

  const html = await readLimitedText(res, MAX_HTML_BYTES);
  const recipe = findRecipeJsonLd(html);

  if (recipe) {
    const title = decodeHtmlEntities(String(recipe.name || 'Importiertes Rezept'));
    const rawIngredients = Array.isArray(recipe.recipeIngredient)
      ? recipe.recipeIngredient.map((x) => decodeHtmlEntities(String(x))).filter(Boolean)
      : [];
    const ingredients: RecipeSection[] = rawIngredients.length
      ? [{ title: '', items: rawIngredients }]
      : [];
    const steps = parseInstructions(recipe.recipeInstructions);
    const prepMinutes = parseIsoDurationMinutes(recipe.prepTime);
    const cookMinutes = parseIsoDurationMinutes(recipe.cookTime);
    const totalMinutes =
      parseIsoDurationMinutes(recipe.totalTime) ??
      (prepMinutes !== null || cookMinutes !== null
        ? (prepMinutes ?? 0) + (cookMinutes ?? 0)
        : null);
    const servings = parseServings(recipe.recipeYield);
    const remoteCoverUrl = extractImageUrl(recipe.image, url);
    const nutritionText = formatNutrition(recipe.nutrition);
    const description =
      typeof recipe.description === 'string' ? decodeHtmlEntities(recipe.description) : '';

    const corpus = [
      title,
      description,
      JSON.stringify(recipe.recipeCategory || ''),
      JSON.stringify(recipe.keywords || ''),
      steps.map((s) => s.items.join(' ')).join(' '),
    ].join(' ');
    const inferred = inferMetadataFromText(corpus);

    return {
      title,
      categories: inferred.categories,
      dietary: inferred.dietary,
      servings,
      difficulty: null,
      method: inferred.method,
      prepMinutes,
      totalMinutes,
      ingredients,
      steps,
      notes: description,
      nutritionText,
      sourceUrl: url.toString(),
      remoteCoverUrl,
    };
  }

  // Fallback: OpenGraph / Title meta tags when a site lacks JSON-LD Recipe markup
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ||
    'Importiertes Rezept';
  const ogDesc =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
  const ogImage =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || null;

  return {
    title: decodeHtmlEntities(ogTitle),
    categories: [],
    dietary: [],
    servings: null,
    difficulty: null,
    method: null,
    prepMinutes: null,
    totalMinutes: null,
    ingredients: [],
    steps: [],
    notes: decodeHtmlEntities(ogDesc),
    nutritionText: '',
    sourceUrl: url.toString(),
    remoteCoverUrl: ogImage ? extractImageUrl(ogImage, url) : null,
  };
}
