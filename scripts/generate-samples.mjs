/**
 * Генерирует демо-контент (мягкие градиентные «кадры») в public/photos
 * и public/videos с помощью ffmpeg. Замените эти файлы своими снимками —
 * или просто удалите их.
 *
 * Запуск: npm run samples
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";

const run = promisify(execFile);
const FFMPEG = ffmpegStatic;

// Свадебная палитра: слоновая кость, шампань, пыльная роза, шалфей…
const PALETTES = [
  ["0xF7F4EE", "0xE9DCC8", "0xC9A96E"],
  ["0xF6EFEA", "0xE3CFC2", "0xB08D6F"],
  ["0xF3F1EC", "0xD9DDD6", "0xAEBBB2"],
  ["0xF8F3EA", "0xDFD3C3", "0xB5A07E"],
  ["0xF5EDE9", "0xD9C3CE", "0xB18A9E"],
  ["0xEFEDE8", "0xC9C4B4", "0x8F9A8B"],
];

const PHOTOS = [
  { name: "sample-photo-01.jpg", s: "1200x1600", type: "radial", palette: 0, seed: 3 },
  { name: "sample-photo-02.jpg", s: "1600x1067", type: "linear", palette: 1, seed: 7 },
  { name: "sample-photo-03.jpg", s: "1440x1440", type: "radial", palette: 2, seed: 11 },
  { name: "sample-photo-04.jpg", s: "1080x1620", type: "linear", palette: 3, seed: 13 },
  { name: "sample-photo-05.jpg", s: "1920x1280", type: "radial", palette: 4, seed: 17 },
  { name: "sample-photo-06.jpg", s: "1280x1920", type: "linear", palette: 5, seed: 19 },
  { name: "sample-photo-07.jpg", s: "1600x1000", type: "radial", palette: 1, seed: 23 },
  { name: "sample-photo-08.jpg", s: "1100x1500", type: "linear", palette: 2, seed: 29 },
  { name: "sample-photo-09.jpg", s: "1500x1100", type: "radial", palette: 3, seed: 31 },
  { name: "sample-photo-10.jpg", s: "1350x1750", type: "linear", palette: 4, seed: 37 },
  { name: "sample-photo-11.jpg", s: "1750x1350", type: "radial", palette: 5, seed: 41 },
  { name: "sample-photo-12.jpg", s: "1200x1200", type: "linear", palette: 0, seed: 43 },
  { name: "sample-photo-13.jpg", s: "1400x1860", type: "radial", palette: 2, seed: 47 },
  { name: "sample-photo-14.jpg", s: "1860x1400", type: "linear", palette: 1, seed: 53 },
];

const VIDEOS = [
  { name: "sample-video-01.mp4", s: "1280x720", type: "linear", palette: 1, seed: 101, dur: 6 },
  { name: "sample-video-02.mp4", s: "720x1280", type: "radial", palette: 4, seed: 103, dur: 6 },
  { name: "sample-video-03.mp4", s: "1280x720", type: "circular", palette: 2, seed: 107, dur: 6 },
];

function colors(idx) {
  const p = PALETTES[idx];
  return `c0=${p[0]}:c1=${p[1]}:c2=${p[2]}`;
}

async function main() {
  await mkdir(path.join("media", "photos"), { recursive: true });
  await mkdir(path.join("media", "videos"), { recursive: true });

  for (const ph of PHOTOS) {
    const filter = `gradients=s=${ph.s}:type=${ph.type}:${colors(ph.palette)}:nb_colors=3:seed=${ph.seed}:speed=0.02`;
    const out = path.join("media", "photos", ph.name);
    await run(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", filter,
      "-frames:v", "1", "-q:v", "2",
      out,
    ]);
    console.log("✓", out);
  }

  for (const v of VIDEOS) {
    const src = `gradients=s=${v.s}:type=${v.type}:${colors(v.palette)}:nb_colors=3:seed=${v.seed}:duration=${v.dur}:speed=0.08`;
    const vf = `fade=t=in:st=0:d=0.8,fade=t=out:st=${v.dur - 1}:d=1,format=yuv420p`;
    const out = path.join("media", "videos", v.name);
    await run(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", src,
      "-vf", vf,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
      "-movflags", "+faststart", "-an",
      out,
    ]);
    console.log("✓", out);
  }

  console.log("Готово! Не забудьте пересобрать манифест: npm run gallery");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
