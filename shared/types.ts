export const CATEGORIES = [
  'Abendessen',
  'Frühstück',
  'Kuchen',
  'Nachtisch',
  'Snack',
  'Beilage',
  'Getränk',
] as const;

export const DIETARY_TAGS = [
  'Vegan',
  'Vegetarisch',
  'Milchfrei',
  'Scharf',
  'Alkoholhaltig',
] as const;

export const DIFFICULTIES = ['Einfach', 'Mittel', 'Schwer'] as const;

export const METHODS = ['Backen', 'Kochen', 'Zubereiten'] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];
export type CookingMethod = (typeof METHODS)[number];

export interface RecipeSection {
  title: string;
  items: string[];
}

export interface RecipeSummary {
  id: string;
  title: string;
  categories: string[];
  dietary: string[];
  servings: number | null;
  servingsUnit: string;
  difficulty: string | null;
  method: string | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
  coverImageId: string | null;
  needsReview: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RecipeDetail extends RecipeSummary {
  ingredients: RecipeSection[];
  steps: RecipeSection[];
  notes: string;
  nutritionText: string;
  nutritionImageId: string | null;
  sourceUrl: string;
}

export interface RecipePayload {
  title: string;
  categories: string[];
  dietary: string[];
  servings: number | null;
  servingsUnit?: string;
  difficulty: string | null;
  method: string | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
  coverImageId: string | null;
  coverImageDataUrl?: string | null;
  ingredients: RecipeSection[];
  steps: RecipeSection[];
  notes: string;
  nutritionText: string;
  nutritionImageId: string | null;
  nutritionImageDataUrl?: string | null;
  sourceUrl: string;
}

export interface AuthState {
  pinConfigured: boolean;
  isAdmin: boolean;
  cookbookTitle: string;
  heroImageId: string | null;
  pendingInboxCount: number;
}

export type PhotoInboxStatus = 'pending' | 'processing' | 'needs_review' | 'done' | 'error';

export interface PhotoInboxItem {
  id: string;
  status: PhotoInboxStatus;
  instruction: string;
  imageIds: string[];
  coverImageId: string | null;
  createdRecipeId: string | null;
  resultNote: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreatePhotoInboxPayload {
  images: string[];
  coverIndex?: number | null;
  instruction?: string;
}

export interface ImportedRecipeDraft {
  title: string;
  categories: string[];
  dietary: string[];
  servings: number | null;
  difficulty: string | null;
  method: string | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
  ingredients: RecipeSection[];
  steps: RecipeSection[];
  notes: string;
  nutritionText: string;
  sourceUrl: string;
  remoteCoverUrl: string | null;
}
