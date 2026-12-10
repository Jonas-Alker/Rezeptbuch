import { Hono } from 'hono/tiny';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AuthState, CreatePhotoInboxPayload, RecipePayload } from '../shared/types';
import {
  createAdminSessionToken,
  hashPin,
  timingSafeEqual,
  verifyAdminSessionToken,
  verifyPin,
} from './auth';
import {
  countPendingPhotoInbox,
  createPhotoInboxItem,
  createRecipe,
  deletePhotoInboxItem,
  deleteRecipe,
  ensureDatabaseReady,
  getImageRecord,
  getOrCreateSessionSecret,
  getRecipeById,
  getSetting,
  listPhotoInbox,
  listRecipes,
  setSetting,
  updatePhotoInboxInstruction,
  updateRecipe,
} from './db';
import { assertSafeExternalUrl, importRecipeFromUrl } from './urlImport';
import { processInboxItemWithWorkersAi, runOverduePhotoInboxFallback } from './aiFallback';

interface Env {
  DB: D1Database;
  AI?: Ai;
  ADMIN_PIN?: string;
}

const COOKIE_NAME = 'rezeptbuch_admin';
const app = new Hono<{ Bindings: Env }>();

function isSecureRequest(url: string): boolean {
  return url.startsWith('https://');
}

async function isAuthenticatedAdmin(c: {
  env: Env;
  req: { raw: Request };
}): Promise<boolean> {
  const token = getCookie(c as never, COOKIE_NAME);
  if (!token) return false;
  const secret = await getOrCreateSessionSecret(c.env.DB);
  return verifyAdminSessionToken(token, secret);
}

app.use('/api/*', async (c, next) => {
  await ensureDatabaseReady(c.env.DB);
  await next();
});

app.get('/api/health', (c) => c.json({ ok: true }));

app.get('/api/auth/state', async (c) => {
  const storedHash = await getSetting(c.env.DB, 'admin_pin_hash');
  const pinConfigured = Boolean(storedHash || c.env.ADMIN_PIN);
  const isAdmin = await isAuthenticatedAdmin(c);
  const cookbookTitle = (await getSetting(c.env.DB, 'cookbook_title')) || 'Saskias Rezeptbuch';
  const heroImageId = await getSetting(c.env.DB, 'hero_image_id');
  const pendingInboxCount = isAdmin ? await countPendingPhotoInbox(c.env.DB) : 0;

  const state: AuthState = {
    pinConfigured,
    isAdmin,
    cookbookTitle,
    heroImageId,
    pendingInboxCount,
  };
  return c.json(state);
});

app.post('/api/auth/setup', async (c) => {
  const storedHash = await getSetting(c.env.DB, 'admin_pin_hash');
  if (storedHash || c.env.ADMIN_PIN) {
    return c.json({ error: 'Es wurde bereits eine Bearbeitungs-PIN festgelegt.' }, 409);
  }

  const body = (await c.req.json().catch(() => ({}))) as { pin?: string };
  const pin = String(body.pin || '').trim();
  if (pin.length < 4 || pin.length > 32) {
    return c.json({ error: 'Bitte wähle eine PIN mit 4 bis 32 Zeichen.' }, 400);
  }

  const hashed = await hashPin(pin);
  await setSetting(c.env.DB, 'admin_pin_hash', hashed);

  const secret = await getOrCreateSessionSecret(c.env.DB);
  const token = await createAdminSessionToken(secret);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureRequest(c.req.url),
    sameSite: 'Lax',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  });

  return c.json({ ok: true, isAdmin: true, pinConfigured: true });
});

app.post('/api/auth/login', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { pin?: string };
  const pin = String(body.pin || '').trim();
  if (!pin) {
    return c.json({ error: 'Bitte gib die PIN ein.' }, 400);
  }

  const storedHash = await getSetting(c.env.DB, 'admin_pin_hash');
  let valid = false;

  if (storedHash) {
    valid = await verifyPin(pin, storedHash);
  } else if (c.env.ADMIN_PIN) {
    valid = timingSafeEqual(pin, c.env.ADMIN_PIN);
  } else {
    return c.json({ error: 'Noch keine PIN eingerichtet.' }, 400);
  }

  if (!valid) {
    return c.json({ error: 'PIN ist nicht korrekt.' }, 401);
  }

  const secret = await getOrCreateSessionSecret(c.env.DB);
  const token = await createAdminSessionToken(secret);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureRequest(c.req.url),
    sameSite: 'Lax',
    path: '/',
    maxAge: 14 * 24 * 60 * 60,
  });

  return c.json({ ok: true, isAdmin: true });
});

app.post('/api/auth/logout', (c) => {
  deleteCookie(c, COOKIE_NAME, { path: '/' });
  return c.json({ ok: true });
});

app.post('/api/auth/change-pin', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Nicht angemeldet.' }, 401);
  }
  const body = (await c.req.json().catch(() => ({}))) as { newPin?: string };
  const newPin = String(body.newPin || '').trim();
  if (newPin.length < 4 || newPin.length > 32) {
    return c.json({ error: 'Bitte wähle eine PIN mit 4 bis 32 Zeichen.' }, 400);
  }
  await setSetting(c.env.DB, 'admin_pin_hash', await hashPin(newPin));
  return c.json({ ok: true });
});

// Public read endpoints
app.get('/api/recipes', async (c) => {
  const recipes = await listRecipes(c.env.DB);
  return c.json({ recipes });
});

app.get('/api/recipes/:id', async (c) => {
  const recipe = await getRecipeById(c.env.DB, c.req.param('id'));
  if (!recipe) {
    return c.json({ error: 'Rezept nicht gefunden.' }, 404);
  }
  return c.json({ recipe });
});

app.get('/api/images/:id', async (c) => {
  const id = c.req.param('id');
  const record = await getImageRecord(c.env.DB, id);
  if (!record) {
    return c.json({ error: 'Bild nicht gefunden.' }, 404);
  }
  return new Response(record.bytes, {
    headers: {
      'Content-Type': record.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: `"${id}"`,
    },
  });
});

// Admin write endpoints
app.post('/api/recipes', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  try {
    const payload = (await c.req.json()) as RecipePayload;
    const recipe = await createRecipe(c.env.DB, payload);
    return c.json({ recipe }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.' }, 400);
  }
});

app.put('/api/recipes/:id', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  try {
    const payload = (await c.req.json()) as RecipePayload;
    const recipe = await updateRecipe(c.env.DB, c.req.param('id'), payload);
    if (!recipe) return c.json({ error: 'Rezept nicht gefunden.' }, 404);
    return c.json({ recipe });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.' }, 400);
  }
});

app.delete('/api/recipes/:id', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  const deleted = await deleteRecipe(c.env.DB, c.req.param('id'));
  if (!deleted) return c.json({ error: 'Rezept nicht gefunden.' }, 404);
  return c.json({ ok: true });
});

app.get('/api/inbox', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  const items = await listPhotoInbox(c.env.DB);
  return c.json({ items });
});

app.post('/api/inbox', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  try {
    const payload = (await c.req.json()) as CreatePhotoInboxPayload;
    const item = await createPhotoInboxItem(c.env.DB, payload);
    return c.json({ item }, 201);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Foto-Upload fehlgeschlagen.' },
      400
    );
  }
});

app.patch('/api/inbox/:id', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  const body = (await c.req.json().catch(() => ({}))) as { instruction?: string };
  const item = await updatePhotoInboxInstruction(c.env.DB, c.req.param('id'), String(body.instruction || ''));
  if (!item) return c.json({ error: 'Eintrag nicht gefunden.' }, 404);
  return c.json({ item });
});

app.delete('/api/inbox/:id', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  const deleted = await deletePhotoInboxItem(c.env.DB, c.req.param('id'));
  if (!deleted) return c.json({ error: 'Eintrag nicht gefunden.' }, 404);
  return c.json({ ok: true });
});

app.post('/api/inbox/:id/fallback-now', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  if (!c.env.AI) {
    return c.json({ error: 'Cloudflare Workers AI ist nicht gebunden.' }, 500);
  }
  try {
    const res = await processInboxItemWithWorkersAi(
      c.env.DB,
      c.env.AI,
      c.req.param('id'),
      'Vorab per Cloudflare KI extrahiert – wartet auf Überprüfung durch Antigravity.'
    );
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Cloudflare-KI-Extraktion fehlgeschlagen.' },
      500
    );
  }
});

app.post('/api/import-url', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Bitte zuerst mit der Bearbeitungs-PIN anmelden.' }, 401);
  }
  try {
    const body = (await c.req.json()) as { url?: string };
    const draft = await importRecipeFromUrl(String(body.url || ''));
    return c.json({ draft });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Import fehlgeschlagen.' },
      400
    );
  }
});

app.get('/api/proxy-image', async (c) => {
  if (!(await isAuthenticatedAdmin(c))) {
    return c.json({ error: 'Nicht angemeldet.' }, 401);
  }
  try {
    const targetUrl = assertSafeExternalUrl(c.req.query('url') || '');
    const res = await fetch(targetUrl.toString(), {
      headers: { 'user-agent': 'Mozilla/5.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return c.json({ error: 'Bild konnte nicht geladen werden.' }, 400);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      return c.json({ error: 'Ziel-URL ist kein Bild.' }, 400);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 8_000_000) {
      return c.json({ error: 'Bild ist zu groß.' }, 400);
    }
    return new Response(buf, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Bild konnte nicht geladen werden.' },
      400
    );
  }
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },
  scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      ensureDatabaseReady(env.DB).then(() => runOverduePhotoInboxFallback(env.DB, env.AI))
    );
  },
};
