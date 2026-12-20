/**
 * Следит за папками public/photos и public/videos и пересобирает
 * манифест при изменениях — галерея в браузере обновляется на лету.
 * Используется командой `npm run dev`.
 */
import chokidar from "chokidar";
import { buildManifest } from "./lib/manifest.mjs";

let timer = null;
let running = false;

async function rebuild(reason) {
  if (running) return;
  running = true;
  try {
    const { photos, videos } = await buildManifest();
    console.log(
      `[gallery] ${reason}: пересобран манифест — ${photos} фото, ${videos} видео`,
    );
  } catch (err) {
    console.error("[gallery] не удалось пересобрать манифест:", err);
  } finally {
    running = false;
  }
}

const watcher = chokidar.watch(["media/photos", "media/videos"], {
  ignoreInitial: true,
  awaitWriteFinish: { stabilityThreshold: 600, pollInterval: 100 },
});

watcher.on("all", (event, filePath) => {
  clearTimeout(timer);
  timer = setTimeout(() => rebuild(`${event}: ${filePath}`), 400);
});

console.log("[gallery] слежу за media/photos и media/videos…");
