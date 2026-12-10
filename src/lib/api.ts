import type {
  AuthState,
  CreatePhotoInboxPayload,
  ImportedRecipeDraft,
  PhotoInboxItem,
  RecipeDetail,
  RecipePayload,
  RecipeSummary,
} from '../../shared/types';

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Anfrage fehlgeschlagen (${res.status})`);
  }
  return data;
}

export function fetchAuthState(): Promise<AuthState> {
  return apiFetch<AuthState>('/api/auth/state');
}

export function setupAdminPin(pin: string): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export function loginAdminPin(pin: string): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export function logoutAdmin(): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/logout', { method: 'POST' });
}

export function changeAdminPin(newPin: string): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/change-pin', {
    method: 'POST',
    body: JSON.stringify({ newPin }),
  });
}

export async function fetchRecipes(): Promise<RecipeSummary[]> {
  const res = await apiFetch<{ recipes: RecipeSummary[] }>('/api/recipes');
  return res.recipes;
}

export async function fetchRecipeDetail(id: string): Promise<RecipeDetail> {
  const res = await apiFetch<{ recipe: RecipeDetail }>(
    `/api/recipes/${encodeURIComponent(id)}`
  );
  return res.recipe;
}

export async function createRecipeApi(payload: RecipePayload): Promise<RecipeDetail> {
  const res = await apiFetch<{ recipe: RecipeDetail }>('/api/recipes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.recipe;
}

export async function updateRecipeApi(
  id: string,
  payload: RecipePayload
): Promise<RecipeDetail> {
  const res = await apiFetch<{ recipe: RecipeDetail }>(
    `/api/recipes/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return res.recipe;
}

export function deleteRecipeApi(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/recipes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function importRecipeUrlApi(url: string): Promise<ImportedRecipeDraft> {
  const res = await apiFetch<{ draft: ImportedRecipeDraft }>('/api/import-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  return res.draft;
}

export async function fetchPhotoInbox(): Promise<PhotoInboxItem[]> {
  const res = await apiFetch<{ items: PhotoInboxItem[] }>('/api/inbox');
  return res.items;
}

export async function createPhotoInboxApi(
  payload: CreatePhotoInboxPayload
): Promise<PhotoInboxItem> {
  const res = await apiFetch<{ item: PhotoInboxItem }>('/api/inbox', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.item;
}

export async function updatePhotoInboxInstructionApi(
  id: string,
  instruction: string
): Promise<PhotoInboxItem> {
  const res = await apiFetch<{ item: PhotoInboxItem }>(
    `/api/inbox/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ instruction }),
    }
  );
  return res.item;
}

export function deletePhotoInboxApi(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/inbox/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function triggerInboxFallbackApi(
  id: string
): Promise<{ ok: boolean; recipeId: string; title: string }> {
  return apiFetch(`/api/inbox/${encodeURIComponent(id)}/fallback-now`, {
    method: 'POST',
  });
}

export function imageUrl(id: string | null | undefined): string | null {
  if (!id) return null;
  return `/api/images/${encodeURIComponent(id)}`;
}

async function compressBlobToDataUrl(
  blob: Blob,
  maxWidth = 1100,
  quality = 0.78
): Promise<{ dataUrl: string; byteSize: number }> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
      el.src = bitmapUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas wird vom Browser nicht unterstützt.');
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    // Keep payload comfortably within D1 row limit (larger budget for high-res OCR photos)
    const maxDataUrlLen = maxWidth >= 1500 ? 960_000 : 640_000;
    if (dataUrl.length > maxDataUrlLen) {
      dataUrl = canvas.toDataURL('image/webp', 0.66);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      }
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const byteSize = Math.floor((base64Part.length * 3) / 4);
    return { dataUrl, byteSize };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function compressImageFile(
  file: File,
  maxWidth = 1100,
  quality = 0.78
): Promise<{ dataUrl: string; byteSize: number }> {
  return compressBlobToDataUrl(file, maxWidth, quality);
}

export async function fetchAndCompressRemoteImage(
  remoteUrl: string
): Promise<{ dataUrl: string; byteSize: number } | null> {
  try {
    const res = await fetch(
      `/api/proxy-image?url=${encodeURIComponent(remoteUrl)}`,
      { credentials: 'same-origin' }
    );
    if (!res.ok) return null;
    const blob = await res.blob();
    return await compressBlobToDataUrl(blob, 1100, 0.76);
  } catch {
    return null;
  }
}
