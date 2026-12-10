import {
  CATEGORIES,
  DIETARY_TAGS,
  DIFFICULTIES,
  METHODS,
  type RecipePayload,
  type RecipeSection,
} from '../shared/types';
import { createRecipe } from './db';

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
const PRIMARY_VISION_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const FALLBACK_VISION_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

interface InboxRow {
  id: string;
  status: string;
  instruction: string;
  image_ids_json: string;
  cover_image_id: string | null;
  created_at: number;
}

interface ImageRow {
  id: string;
  mime_type: string;
  data_base64: string;
}

interface ExtractedJson {
  title?: string;
  categories?: string[];
  dietary?: string[];
  servings?: number | null;
  servingsUnit?: string;
  difficulty?: string | null;
  method?: string | null;
  prepMinutes?: number | null;
  totalMinutes?: number | null;
  ingredients?: RecipeSection[];
  steps?: RecipeSection[];
  notes?: string;
  nutritionText?: string;
}

function extractJsonObject(raw: unknown): ExtractedJson {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    if (typeof rec.title === 'string') return rec as ExtractedJson;
    if (typeof rec.response === 'string') return extractJsonObject(rec.response);
    if (rec.response && typeof rec.response === 'object') return rec.response as ExtractedJson;
  }
  const text = String(raw ?? '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('KI-Antwort enthielt kein gültiges JSON.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as ExtractedJson;
}

async function runVisionExtraction(
  ai: Ai,
  images: ImageRow[],
  instruction: string
): Promise<ExtractedJson> {
  const systemPrompt = [
    'Du bist ein präziser deutscher Rezept-Extraktor.',
    'Lies alle bereitgestellten Fotos (Kochbuchseiten / Notizen) sorgfältig aus und gib AUSSCHLIESSLICH ein einzelnes gültiges JSON-Objekt ohne Markdown-Erklärung zurück.',
    `Erlaubte Kategorien (Mehrfachwahl): ${CATEGORIES.join(', ')}.`,
    `Erlaubte Ernährungshinweise (Mehrfachwahl): ${DIETARY_TAGS.join(', ')}.`,
    `Erlaubte Schwierigkeitsgrade: ${DIFFICULTIES.join(', ')} oder null.`,
    `Erlaubte Zubereitungsarten: ${METHODS.join(', ')} oder null.`,
    'Unterteile lange Zubereitungstexte in klare, kurze Einzelschritte.',
    'Schema: {"title":"string","categories":["..."],"dietary":["..."],"servings":4,"servingsUnit":"Portionen","difficulty":"Einfach","method":"Backen","prepMinutes":20,"totalMinutes":45,"ingredients":[{"title":"","items":["250 g Mehl"]}],"steps":[{"title":"","items":["Schritt 1..."]}],"notes":"","nutritionText":""}',
  ].join(' ');

  const userText = instruction
    ? `Extrahiere genau dieses Rezept aus den angehängten Fotos. WICHTIGER HINWEIS DES NUTZERS: ${instruction}`
    : 'Extrahiere das Rezept aus den angehängten Fotos vollständig auf Deutsch als JSON.';

  const userContent: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
    { type: 'text', text: userText },
    ...images.map((img) => ({
      type: 'image_url',
      image_url: { url: `data:${img.mime_type};base64,${img.data_base64}` },
    })),
  ];

  const payload = {
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    max_tokens: 2400,
    temperature: 0.1,
  };

  try {
    const out = await (ai as unknown as { run: (m: string, p: unknown) => Promise<unknown> }).run(
      PRIMARY_VISION_MODEL,
      payload
    );
    return extractJsonObject(out);
  } catch {
    const out = await (ai as unknown as { run: (m: string, p: unknown) => Promise<unknown> }).run(
      FALLBACK_VISION_MODEL,
      payload
    );
    return extractJsonObject(out);
  }
}

export async function processInboxItemWithWorkersAi(
  db: D1Database,
  ai: Ai,
  inboxId: string,
  reasonLabel: string
): Promise<{ recipeId: string; title: string }> {
  const row = await db
    .prepare('SELECT * FROM photo_inbox WHERE id = ?')
    .bind(inboxId)
    .first<InboxRow>();
  if (!row) throw new Error('Posteingang-Eintrag nicht gefunden.');

  let imageIds: string[] = [];
  try {
    imageIds = JSON.parse(row.image_ids_json) as string[];
  } catch {
    imageIds = [];
  }
  if (!Array.isArray(imageIds) || imageIds.length === 0) {
    throw new Error('Keine Fotos im Eintrag vorhanden.');
  }

  await db
    .prepare(`UPDATE photo_inbox SET status = 'processing', updated_at = ? WHERE id = ?`)
    .bind(Date.now(), inboxId)
    .run();

  try {
    const images: ImageRow[] = [];
    for (const id of imageIds.slice(0, 5)) {
      const img = await db
        .prepare('SELECT id, mime_type, data_base64 FROM images WHERE id = ?')
        .bind(id)
        .first<ImageRow>();
      if (img) images.push(img);
    }
    if (images.length === 0) {
      throw new Error('Fotos konnten nicht aus der Datenbank geladen werden.');
    }

    const extracted = await runVisionExtraction(ai, images, row.instruction || '');

    const validCats = (extracted.categories || []).filter((c) =>
      (CATEGORIES as readonly string[]).includes(c)
    );
    const validDiet = (extracted.dietary || []).filter((d) =>
      (DIETARY_TAGS as readonly string[]).includes(d)
    );
    const validDiff =
      extracted.difficulty && (DIFFICULTIES as readonly string[]).includes(extracted.difficulty)
        ? extracted.difficulty
        : null;
    const validMethod =
      extracted.method && (METHODS as readonly string[]).includes(extracted.method)
        ? extracted.method
        : null;

    const recipePayload: RecipePayload = {
      title: String(extracted.title || 'Neues Rezept (KI-Entwurf)').trim(),
      categories: validCats,
      dietary: validDiet,
      servings: typeof extracted.servings === 'number' ? extracted.servings : null,
      servingsUnit: extracted.servingsUnit || 'Portionen',
      difficulty: validDiff,
      method: validMethod,
      prepMinutes: typeof extracted.prepMinutes === 'number' ? extracted.prepMinutes : null,
      totalMinutes: typeof extracted.totalMinutes === 'number' ? extracted.totalMinutes : null,
      coverImageId: row.cover_image_id || null,
      ingredients: Array.isArray(extracted.ingredients) ? extracted.ingredients : [],
      steps: Array.isArray(extracted.steps) ? extracted.steps : [],
      notes: String(extracted.notes || '').trim(),
      nutritionText: String(extracted.nutritionText || '').trim(),
      nutritionImageId: null,
      sourceUrl: '',
    };

    const created = await createRecipe(db, recipePayload, { needsReview: true });

    await db
      .prepare(
        `UPDATE photo_inbox
         SET status = 'needs_review',
             created_recipe_id = ?,
             result_note = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(created.id, reasonLabel, Date.now(), inboxId)
      .run();

    return { recipeId: created.id, title: created.title };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cloudflare-KI-Extraktion fehlgeschlagen.';
    await db
      .prepare(
        `UPDATE photo_inbox
         SET status = 'error',
             result_note = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(msg.slice(0, 300), Date.now(), inboxId)
      .run();
    throw err;
  }
}

export async function runOverduePhotoInboxFallback(db: D1Database, ai?: Ai): Promise<number> {
  if (!ai) return 0;
  const cutoff = Date.now() - FIVE_DAYS_MS;
  const { results } = await db
    .prepare(
      `SELECT id FROM photo_inbox
       WHERE status = 'pending' AND created_at <= ?
       ORDER BY created_at ASC
       LIMIT 3`
    )
    .bind(cutoff)
    .all<{ id: string }>();

  let processed = 0;
  for (const row of results || []) {
    try {
      await processInboxItemWithWorkersAi(
        db,
        ai,
        row.id,
        'Nach 5 Tagen automatisch von Cloudflare KI vorab extrahiert – wartet auf Überprüfung durch Antigravity.'
      );
      processed++;
    } catch (err) {
      console.error('Fallback AI extraction failed for', row.id, err);
    }
  }
  return processed;
}
