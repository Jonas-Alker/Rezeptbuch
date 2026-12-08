import type {
  RecipeDetail,
  RecipePayload,
  RecipeSection,
  RecipeSummary,
} from '../shared/types';
import { generateRandomHex } from './auth';

const SAFE_DATA_IMAGE_RE = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/;
const MAX_IMAGE_BASE64_LEN = 800_000; // ~600 KB binary cap

let schemaInitialized = false;

export async function ensureDatabaseReady(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY,
        mime_type TEXT NOT NULL,
        data_base64 TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        byte_size INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS recipes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        categories_json TEXT NOT NULL DEFAULT '[]',
        dietary_json TEXT NOT NULL DEFAULT '[]',
        servings REAL,
        servings_unit TEXT NOT NULL DEFAULT 'Portionen',
        difficulty TEXT,
        method TEXT,
        prep_minutes INTEGER,
        total_minutes INTEGER,
        cover_image_id TEXT,
        ingredients_json TEXT NOT NULL DEFAULT '[]',
        steps_json TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        nutrition_text TEXT NOT NULL DEFAULT '',
        nutrition_image_id TEXT,
        source_url TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_recipes_updated_at ON recipes(updated_at DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_recipes_method ON recipes(method)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_recipes_difficulty ON recipes(difficulty)`),
  ]);
  schemaInitialized = true;
}

export async function getSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(key, value, Date.now())
    .run();
}

export async function getOrCreateSessionSecret(db: D1Database): Promise<string> {
  const existing = await getSetting(db, 'session_secret');
  if (existing) return existing;
  const fresh = generateRandomHex(32);
  await setSetting(db, 'session_secret', fresh);
  return fresh;
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `rezept-${crypto.randomUUID().slice(0, 8)}`;
}

async function allocateUniqueSlug(db: D1Database, title: string): Promise<string> {
  const base = slugifyTitle(title);
  let candidate = base;
  for (let i = 2; i < 50; i++) {
    const exists = await db
      .prepare('SELECT 1 AS found FROM recipes WHERE id = ?')
      .bind(candidate)
      .first();
    if (!exists) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

function safeJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

interface RecipeRow {
  id: string;
  title: string;
  categories_json: string;
  dietary_json: string;
  servings: number | null;
  servings_unit: string | null;
  difficulty: string | null;
  method: string | null;
  prep_minutes: number | null;
  total_minutes: number | null;
  cover_image_id: string | null;
  ingredients_json?: string;
  steps_json?: string;
  notes?: string;
  nutrition_text?: string;
  nutrition_image_id?: string | null;
  source_url?: string;
  created_at: number;
  updated_at: number;
}

function mapSummary(row: RecipeRow): RecipeSummary {
  return {
    id: row.id,
    title: row.title,
    categories: safeJsonArray<string>(row.categories_json),
    dietary: safeJsonArray<string>(row.dietary_json),
    servings: row.servings,
    servingsUnit: row.servings_unit || 'Portionen',
    difficulty: row.difficulty,
    method: row.method,
    prepMinutes: row.prep_minutes,
    totalMinutes: row.total_minutes,
    coverImageId: row.cover_image_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDetail(row: RecipeRow): RecipeDetail {
  return {
    ...mapSummary(row),
    ingredients: safeJsonArray<RecipeSection>(row.ingredients_json),
    steps: safeJsonArray<RecipeSection>(row.steps_json),
    notes: row.notes || '',
    nutritionText: row.nutrition_text || '',
    nutritionImageId: row.nutrition_image_id ?? null,
    sourceUrl: row.source_url || '',
  };
}

export async function listRecipes(db: D1Database): Promise<RecipeSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT id, title, categories_json, dietary_json, servings, servings_unit,
              difficulty, method, prep_minutes, total_minutes, cover_image_id,
              created_at, updated_at
       FROM recipes
       ORDER BY title COLLATE NOCASE ASC`
    )
    .all<RecipeRow>();
  return (results || []).map(mapSummary);
}

export async function getRecipeById(db: D1Database, id: string): Promise<RecipeDetail | null> {
  const row = await db
    .prepare('SELECT * FROM recipes WHERE id = ?')
    .bind(id)
    .first<RecipeRow>();
  return row ? mapDetail(row) : null;
}

export async function saveImageDataUrl(db: D1Database, dataUrl: string): Promise<string> {
  const trimmed = dataUrl.trim();
  const match = trimmed.match(SAFE_DATA_IMAGE_RE);
  if (!match) {
    throw new Error('Ungültiges Bildformat (erlaubt: WebP, JPEG, PNG).');
  }
  const [, mimeType, base64] = match;
  if (base64.length > MAX_IMAGE_BASE64_LEN) {
    throw new Error('Das Bild ist zu groß. Bitte ein kleineres Bild wählen.');
  }
  const byteSize = Math.floor((base64.length * 3) / 4);
  const id = `img-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  await db
    .prepare(
      `INSERT INTO images (id, mime_type, data_base64, byte_size, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(id, mimeType, base64, byteSize, Date.now())
    .run();
  return id;
}

export async function getImageRecord(
  db: D1Database,
  id: string
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const row = await db
    .prepare('SELECT mime_type, data_base64 FROM images WHERE id = ?')
    .bind(id)
    .first<{ mime_type: string; data_base64: string }>();
  if (!row) return null;

  const binary = atob(row.data_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mimeType: row.mime_type, bytes };
}

async function deleteImageIfOrphaned(db: D1Database, imageId: string | null): Promise<void> {
  if (!imageId || imageId === 'hero-cover') return;
  const stillUsed = await db
    .prepare(
      `SELECT 1 AS used FROM recipes WHERE cover_image_id = ? OR nutrition_image_id = ? LIMIT 1`
    )
    .bind(imageId, imageId)
    .first();
  if (!stillUsed) {
    await db.prepare('DELETE FROM images WHERE id = ?').bind(imageId).run();
  }
}

function sanitizeSections(sections: RecipeSection[] | undefined): RecipeSection[] {
  if (!Array.isArray(sections)) return [];
  return sections
    .map((s) => ({
      title: String(s?.title ?? '').trim(),
      items: Array.isArray(s?.items)
        ? s.items.map((item) => String(item ?? '').trim()).filter(Boolean)
        : [],
    }))
    .filter((s) => s.items.length > 0);
}

function sanitizeStringArray(arr: string[] | undefined): string[] {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map((s) => String(s ?? '').trim()).filter(Boolean))];
}

function sanitizePositiveNumber(val: number | null | undefined): number | null {
  if (val === null || val === undefined || val === ('' as unknown)) return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function createRecipe(
  db: D1Database,
  payload: RecipePayload
): Promise<RecipeDetail> {
  const title = String(payload.title || '').trim();
  if (!title) throw new Error('Bitte gib einen Rezepttitel an.');

  const id = await allocateUniqueSlug(db, title);
  let coverImageId = payload.coverImageId || null;
  if (payload.coverImageDataUrl) {
    coverImageId = await saveImageDataUrl(db, payload.coverImageDataUrl);
  }

  let nutritionImageId = payload.nutritionImageId || null;
  if (payload.nutritionImageDataUrl) {
    nutritionImageId = await saveImageDataUrl(db, payload.nutritionImageDataUrl);
  }

  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO recipes (
        id, title, categories_json, dietary_json, servings, servings_unit,
        difficulty, method, prep_minutes, total_minutes, cover_image_id,
        ingredients_json, steps_json, notes, nutrition_text, nutrition_image_id,
        source_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      title,
      JSON.stringify(sanitizeStringArray(payload.categories)),
      JSON.stringify(sanitizeStringArray(payload.dietary)),
      sanitizePositiveNumber(payload.servings),
      (payload.servingsUnit || 'Portionen').trim() || 'Portionen',
      payload.difficulty?.trim() || null,
      payload.method?.trim() || null,
      sanitizePositiveNumber(payload.prepMinutes),
      sanitizePositiveNumber(payload.totalMinutes),
      coverImageId,
      JSON.stringify(sanitizeSections(payload.ingredients)),
      JSON.stringify(sanitizeSections(payload.steps)),
      String(payload.notes || '').trim(),
      String(payload.nutritionText || '').trim(),
      nutritionImageId,
      String(payload.sourceUrl || '').trim(),
      now,
      now
    )
    .run();

  const created = await getRecipeById(db, id);
  if (!created) throw new Error('Rezept konnte nicht geladen werden.');
  return created;
}

export async function updateRecipe(
  db: D1Database,
  id: string,
  payload: RecipePayload
): Promise<RecipeDetail | null> {
  const existing = await getRecipeById(db, id);
  if (!existing) return null;

  const title = String(payload.title || '').trim();
  if (!title) throw new Error('Bitte gib einen Rezepttitel an.');

  let coverImageId = payload.coverImageId ?? null;
  if (payload.coverImageDataUrl) {
    coverImageId = await saveImageDataUrl(db, payload.coverImageDataUrl);
  }

  let nutritionImageId = payload.nutritionImageId ?? null;
  if (payload.nutritionImageDataUrl) {
    nutritionImageId = await saveImageDataUrl(db, payload.nutritionImageDataUrl);
  }

  await db
    .prepare(
      `UPDATE recipes SET
        title = ?,
        categories_json = ?,
        dietary_json = ?,
        servings = ?,
        servings_unit = ?,
        difficulty = ?,
        method = ?,
        prep_minutes = ?,
        total_minutes = ?,
        cover_image_id = ?,
        ingredients_json = ?,
        steps_json = ?,
        notes = ?,
        nutrition_text = ?,
        nutrition_image_id = ?,
        source_url = ?,
        updated_at = ?
      WHERE id = ?`
    )
    .bind(
      title,
      JSON.stringify(sanitizeStringArray(payload.categories)),
      JSON.stringify(sanitizeStringArray(payload.dietary)),
      sanitizePositiveNumber(payload.servings),
      (payload.servingsUnit || 'Portionen').trim() || 'Portionen',
      payload.difficulty?.trim() || null,
      payload.method?.trim() || null,
      sanitizePositiveNumber(payload.prepMinutes),
      sanitizePositiveNumber(payload.totalMinutes),
      coverImageId,
      JSON.stringify(sanitizeSections(payload.ingredients)),
      JSON.stringify(sanitizeSections(payload.steps)),
      String(payload.notes || '').trim(),
      String(payload.nutritionText || '').trim(),
      nutritionImageId,
      String(payload.sourceUrl || '').trim(),
      Date.now(),
      id
    )
    .run();

  if (existing.coverImageId && existing.coverImageId !== coverImageId) {
    await deleteImageIfOrphaned(db, existing.coverImageId);
  }
  if (existing.nutritionImageId && existing.nutritionImageId !== nutritionImageId) {
    await deleteImageIfOrphaned(db, existing.nutritionImageId);
  }

  return getRecipeById(db, id);
}

export async function deleteRecipe(db: D1Database, id: string): Promise<boolean> {
  const existing = await getRecipeById(db, id);
  if (!existing) return false;
  await db.prepare('DELETE FROM recipes WHERE id = ?').bind(id).run();
  await deleteImageIfOrphaned(db, existing.coverImageId);
  await deleteImageIfOrphaned(db, existing.nutritionImageId);
  return true;
}
