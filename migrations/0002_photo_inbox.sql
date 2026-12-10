CREATE TABLE IF NOT EXISTS photo_inbox (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',
  instruction TEXT NOT NULL DEFAULT '',
  image_ids_json TEXT NOT NULL DEFAULT '[]',
  cover_image_id TEXT,
  created_recipe_id TEXT,
  result_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photo_inbox_status_created ON photo_inbox(status, created_at DESC);
