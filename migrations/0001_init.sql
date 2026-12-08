CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  byte_size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_recipes_updated_at ON recipes(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_recipes_method ON recipes(method);
CREATE INDEX IF NOT EXISTS idx_recipes_difficulty ON recipes(difficulty);
