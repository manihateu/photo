/**
 * Однократно собирает манифест галереи.
 * Запускается автоматически перед `npm run dev` и `npm run build`,
 * либо вручную: `npm run gallery`.
 */
import { buildManifest } from "./lib/manifest.mjs";

const { photos, videos } = await buildManifest();
console.log(
  `Галерея обновлена: ${photos} фото, ${videos} видео (src/data/manifest.json)`,
);
