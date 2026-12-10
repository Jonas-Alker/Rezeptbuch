import fs from 'node:fs/promises';
import path from 'node:path';

const imageIds = process.argv.slice(2).filter(Boolean);
if (imageIds.length === 0) {
  console.error('Usage: node scripts/fetch-inbox-image.mjs <imageId> [imageId2 ...]');
  process.exit(1);
}

const outDir = 'L:/Code Projekte/Anitgravity/Rezeptbuch/.inbox-tmp';
await fs.mkdir(outDir, { recursive: true });

for (const id of imageIds) {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const url = `https://rezeptbuch.jonas-alker1.workers.dev/api/images/${encodeURIComponent(safeId)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${safeId}: HTTP ${res.status}`);
  }
  const ct = res.headers.get('content-type') || 'image/webp';
  const ext = ct.includes('png') ? 'png' : ct.includes('jpeg') || ct.includes('jpg') ? 'jpg' : 'webp';
  const outPath = path.join(outDir, `${safeId}.${ext}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(outPath, buf);
  console.log(outPath);
}
