/**
 * Общая логика сканирования media/photos и media/videos
 * и записи манифеста в src/data/manifest.json.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { imageSize } from "image-size";

const root = process.cwd();
const photosDir = path.join(root, "media", "photos");
const videosDir = path.join(root, "media", "videos");
const outFile = path.join(root, "src", "data", "manifest.json");

const IMAGE_EXT = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".gif",
  ".svg",
  ".bmp",
]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogv"]);

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

async function listFiles(dir, allowed) {
  if (!existsSync(dir)) return [];
  const dirents = await readdir(dir, { withFileTypes: true });
  return dirents
    .filter(
      (d) =>
        d.isFile() &&
        !d.name.startsWith(".") &&
        allowed.has(path.extname(d.name).toLowerCase()),
    )
    .map((d) => d.name)
    .sort((a, b) => collator.compare(a, b));
}

async function buildPhotos() {
  const files = await listFiles(photosDir, IMAGE_EXT);
  const photos = [];
  for (const file of files) {
    let width = 1600;
    let height = 1200;
    try {
      const buf = await readFile(path.join(photosDir, file));
      const dim = imageSize(buf);
      if (dim.width && dim.height) {
        width = dim.width;
        height = dim.height;
      }
    } catch {
      // не удалось определить размер — используются значения по умолчанию
    }
    photos.push({
      file,
      src: `/api/media/photos/${encodeURIComponent(file)}`,
      width,
      height,
    });
  }
  return photos;
}

async function buildVideos() {
  const files = await listFiles(videosDir, VIDEO_EXT);
  return files.map((file) => ({
    file,
    src: `/api/media/videos/${encodeURIComponent(file)}`,
  }));
}

export async function buildManifest() {
  // Папки создаются автоматически, чтобы их не потерять при клонировании
  await mkdir(photosDir, { recursive: true });
  await mkdir(videosDir, { recursive: true });

  const [photos, videos] = await Promise.all([buildPhotos(), buildVideos()]);
  const manifest = {
    generatedAt: new Date().toISOString(),
    photos,
    videos,
  };
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return { photos: photos.length, videos: videos.length };
}
