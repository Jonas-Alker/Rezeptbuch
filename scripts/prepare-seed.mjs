import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PROJECT_DIR = 'L:/Code Projekte/Anitgravity/Rezeptbuch';
const EXTRACTED_PATH = 'C:/Users/Jonas/.gemini/antigravity/brain/8b8c68a5-99b3-4dce-a9e9-5e369c61ace8/scratch/notion-extracted.json';
const SEED_DIR = 'C:/Users/Jonas/.gemini/antigravity/brain/8b8c68a5-99b3-4dce-a9e9-5e369c61ace8/scratch/seed-sql';

await fs.mkdir(SEED_DIR, { recursive: true });
await fs.mkdir(path.join(PROJECT_DIR, 'data'), { recursive: true });

// 1. Generate PWA PNG icons from public/icon.svg
const svgBuf = await fs.readFile(path.join(PROJECT_DIR, 'public/icon.svg'));
await sharp(svgBuf).resize(192, 192).png().toFile(path.join(PROJECT_DIR, 'public/icon-192.png'));
await sharp(svgBuf).resize(512, 512).png().toFile(path.join(PROJECT_DIR, 'public/icon-512.png'));
await sharp(svgBuf).resize(180, 180).png().toFile(path.join(PROJECT_DIR, 'public/apple-touch-icon.png'));
console.log('Generated PWA PNG icons (192, 512, 180).');

// 2. Load extracted Notion data
const { heroCover, recipes } = JSON.parse(await fs.readFile(EXTRACTED_PATH, 'utf8'));

function slugifyTitle(title) {
  return (
    title
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'rezept'
  );
}

async function downloadAndCompress(url, maxWidth = 1000, quality = 74) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const out = await sharp(buf)
        .rotate()
        .resize({ width: maxWidth, withoutEnlargement: true })
        .webp({ quality })
        .toBuffer({ resolveWithObject: true });
      return {
        mimeType: 'image/webp',
        base64: out.data.toString('base64'),
        width: out.info.width,
        height: out.info.height,
        byteSize: out.data.byteLength,
      };
    } catch (err) {
      if (attempt === 3) {
        console.warn(`  [WARN] Failed image ${url.slice(0, 90)}: ${err.message}`);
        return null;
      }
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  return null;
}

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlNum(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return 'NULL';
  return String(Number(val));
}

const usedSlugs = new Set();
const preparedRecipes = recipes.map((r) => {
  const base = slugifyTitle(r.title);
  let slug = base;
  let i = 2;
  while (usedSlugs.has(slug)) {
    slug = `${base}-${i++}`;
  }
  usedSlugs.add(slug);
  return { ...r, slug };
});

// Download hero cover
const imagesToInsert = [];
if (heroCover) {
  const hero = await downloadAndCompress(heroCover, 1400, 76);
  if (hero) {
    imagesToInsert.push({ id: 'hero-cover', ...hero });
    console.log(`Hero cover compressed: ${(hero.byteSize / 1024).toFixed(1)} KB`);
  }
}

// Download recipe cover & nutrition images in small batches
let totalImageBytes = imagesToInsert.reduce((s, x) => s + x.byteSize, 0);
const CONCURRENCY = 5;

for (let i = 0; i < preparedRecipes.length; i += CONCURRENCY) {
  const batch = preparedRecipes.slice(i, i + CONCURRENCY);
  await Promise.all(
    batch.map(async (r) => {
      if (r.coverUrl) {
        const cover = await downloadAndCompress(r.coverUrl, 1000, 74);
        if (cover) {
          r.coverImageId = `cover-${r.slug}`;
          imagesToInsert.push({ id: r.coverImageId, ...cover });
          totalImageBytes += cover.byteSize;
        }
      }
      if (r.nutritionImages?.length > 0) {
        const nutr = await downloadAndCompress(r.nutritionImages[0].url, 1200, 82);
        if (nutr) {
          r.nutritionImageId = `nutr-${r.slug}`;
          imagesToInsert.push({ id: r.nutritionImageId, ...nutr });
          totalImageBytes += nutr.byteSize;
        }
      }
    })
  );
  process.stdout.write(`Compressed images for ${Math.min(i + CONCURRENCY, preparedRecipes.length)}/${preparedRecipes.length} recipes\r`);
}

console.log(`\nCompressed ${imagesToInsert.length} total images -> ${(totalImageBytes / 1024 / 1024).toFixed(2)} MB total!`);

// 3. Save clean text-only JSON backup into repo data/recipes-backup.json
const backup = preparedRecipes.map((r) => ({
  id: r.slug,
  title: r.title,
  categories: r.categories,
  dietary: r.dietary,
  servings: r.servings,
  difficulty: r.difficulty,
  method: r.method,
  prepMinutes: r.prepMinutes,
  totalMinutes: r.totalMinutes,
  ingredients: r.ingredients,
  steps: r.steps,
  notes: r.notes,
  nutritionText: r.nutritionText,
  sourceUrl: r.sourceUrl,
}));
await fs.writeFile(
  path.join(PROJECT_DIR, 'data/recipes-backup.json'),
  JSON.stringify(backup, null, 2),
  'utf8'
);

// 4. Write chunked SQL seed files (small enough per file for smooth D1 import, ~500 KB each)
const existingFiles = await fs.readdir(SEED_DIR);
for (const f of existingFiles) {
  if (f.endsWith('.sql')) await fs.unlink(path.join(SEED_DIR, f));
}

// 4a. Settings & Recipes SQL
const recipeStmts = [
  `INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('cookbook_title', 'Saskias Rezeptbuch', ${Date.now()});`,
];
if (imagesToInsert.some((img) => img.id === 'hero-cover')) {
  recipeStmts.push(
    `INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES ('hero_image_id', 'hero-cover', ${Date.now()});`
  );
}

for (const r of preparedRecipes) {
  recipeStmts.push(
    `INSERT OR REPLACE INTO recipes (id, title, categories_json, dietary_json, servings, servings_unit, difficulty, method, prep_minutes, total_minutes, cover_image_id, ingredients_json, steps_json, notes, nutrition_text, nutrition_image_id, source_url, created_at, updated_at) VALUES (${sqlStr(r.slug)}, ${sqlStr(r.title)}, ${sqlStr(JSON.stringify(r.categories))}, ${sqlStr(JSON.stringify(r.dietary))}, ${sqlNum(r.servings)}, 'Portionen', ${sqlStr(r.difficulty)}, ${sqlStr(r.method)}, ${sqlNum(r.prepMinutes)}, ${sqlNum(r.totalMinutes)}, ${sqlStr(r.coverImageId || null)}, ${sqlStr(JSON.stringify(r.ingredients))}, ${sqlStr(JSON.stringify(r.steps))}, ${sqlStr(r.notes || '')}, ${sqlStr(r.nutritionText || '')}, ${sqlStr(r.nutritionImageId || null)}, ${sqlStr(r.sourceUrl || '')}, ${sqlNum(r.createdTime)}, ${sqlNum(r.lastEditedTime)});`
  );
}

await fs.writeFile(path.join(SEED_DIR, '00-recipes.sql'), recipeStmts.join('\n'), 'utf8');

// 4b. Image SQL chunks (split >55KB base64 to stay well below D1's 100KB SQL statement limit)
const IMAGES_PER_CHUNK = 5;
const MAX_B64_CHUNK = 55000;
let chunkIdx = 1;
for (let i = 0; i < imagesToInsert.length; i += IMAGES_PER_CHUNK) {
  const chunk = imagesToInsert.slice(i, i + IMAGES_PER_CHUNK);
  const stmts = [];
  for (const img of chunk) {
    if (img.base64.length <= MAX_B64_CHUNK) {
      stmts.push(
        `INSERT OR REPLACE INTO images (id, mime_type, data_base64, width, height, byte_size, created_at) VALUES (${sqlStr(img.id)}, ${sqlStr(img.mimeType)}, ${sqlStr(img.base64)}, ${sqlNum(img.width)}, ${sqlNum(img.height)}, ${sqlNum(img.byteSize)}, ${Date.now()});`
      );
    } else {
      stmts.push(
        `INSERT OR REPLACE INTO images (id, mime_type, data_base64, width, height, byte_size, created_at) VALUES (${sqlStr(img.id)}, ${sqlStr(img.mimeType)}, ${sqlStr(img.base64.slice(0, MAX_B64_CHUNK))}, ${sqlNum(img.width)}, ${sqlNum(img.height)}, ${sqlNum(img.byteSize)}, ${Date.now()});`
      );
      for (let off = MAX_B64_CHUNK; off < img.base64.length; off += MAX_B64_CHUNK) {
        stmts.push(
          `UPDATE images SET data_base64 = data_base64 || ${sqlStr(img.base64.slice(off, off + MAX_B64_CHUNK))} WHERE id = ${sqlStr(img.id)};`
        );
      }
    }
  }
  const fileName = `${String(chunkIdx).padStart(2, '0')}-images.sql`;
  await fs.writeFile(path.join(SEED_DIR, fileName), stmts.join('\n'), 'utf8');
  chunkIdx++;
}

console.log(`Wrote 00-recipes.sql + ${chunkIdx - 1} image SQL chunks to ${SEED_DIR}`);
