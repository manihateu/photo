"use client";

export const CHUNK_SIZE = 4 * 1024 * 1024;

export type MediaMetaResult = {
  width?: number;
  height?: number;
  duration?: number;
  thumb?: Blob;
};

export type UploadResult = { created: any[]; errors: any[] };

export function mediaKind(file: File): "photo" | "video" {
  const m = (file.type || "").toLowerCase();
  if (m.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)) return "video";
  return "photo";
}

function canvasThumb(source: CanvasImageSource, sw: number, sh: number): Promise<Blob | null> {
  if (!sw || !sh) return Promise.resolve(null);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8));
}

export function readMediaMetaAndThumb(file: File, kind: "photo" | "video"): Promise<MediaMetaResult> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (result: MediaMetaResult) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const guard = window.setTimeout(() => done({}), 6000);
    const finish = (result: MediaMetaResult) => { window.clearTimeout(guard); done(result); };

    if (kind === "photo") {
      const img = new window.Image();
      img.onload = async () => {
        const base = { width: img.naturalWidth, height: img.naturalHeight };
        try {
          const thumb = await canvasThumb(img, img.naturalWidth, img.naturalHeight);
          finish({ ...base, thumb: thumb || undefined });
        } catch { finish(base); }
      };
      img.onerror = () => finish({});
      img.src = url;
    } else {
      const video = document.createElement("video");
      video.preload = "auto";
      video.muted = true;
      video.playsInline = true;
      const base = (): MediaMetaResult => ({
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        duration: Number.isFinite(video.duration) ? video.duration : undefined,
      });
      video.onloadeddata = () => {
        const target = Math.min(0.2, Number.isFinite(video.duration) && video.duration > 0 ? video.duration / 10 : 0.2);
        if (target <= 0) { finish(base()); return; }
        try { video.currentTime = target; } catch { finish(base()); }
      };
      video.onseeked = async () => {
        try {
          const thumb = await canvasThumb(video, video.videoWidth, video.videoHeight);
          finish({ ...base(), thumb: thumb || undefined });
        } catch { finish(base()); }
      };
      video.onerror = () => finish({});
      video.src = url;
    }
  });
}

function appendMeta(form: FormData, idx: number, meta: MediaMetaResult) {
  const thumb = meta.thumb;
  if (thumb) form.append(`thumb_${idx}`, thumb, `thumb-${idx}.jpg`);
  const info = {
    width: meta.width || undefined,
    height: meta.height || undefined,
    duration: meta.duration || undefined,
  };
  if (info.width || info.height || info.duration) form.append(`meta_${idx}`, JSON.stringify(info));
}

function requestWithProgress(
  method: string,
  url: string,
  body: XMLHttpRequestBodyInit,
  headers: Record<string, string> | undefined,
  onProgress?: (pct: number) => void,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    if (headers) {
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    }
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data: any = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch { /* пустой ответ */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data?.error || (xhr.status === 413 ? "Сервер отклонил запрос: слишком большой объём" : "Ошибка загрузки")));
    };
    xhr.onerror = () => reject(new Error("Ошибка сети при загрузке"));
    xhr.send(body);
  });
}

async function requestJson(url: string, payload: unknown, token?: string): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { "x-upload-token": token } : {}) },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Ошибка загрузки");
  return data;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
}

export async function uploadMediaFile(
  file: File,
  groupId?: string,
  onProgress?: (pct: number) => void,
): Promise<UploadResult> {
  const meta = await readMediaMetaAndThumb(file, mediaKind(file));
  if (file.size <= CHUNK_SIZE) {
    const form = new FormData();
    if (groupId) form.append("groupId", groupId);
    form.append("files", file);
    appendMeta(form, 0, meta);
    return requestWithProgress("POST", "/api/admin/upload", form, undefined, onProgress);
  }

  const start = await requestJson("/api/admin/upload/chunk?step=start", {
    groupId,
    filename: file.name,
    mime: file.type,
    size: file.size,
  });
  const token = String(start.token || "");
  const chunkSize = Number(start.chunkSize) || CHUNK_SIZE;
  if (!token) throw new Error("Не удалось начать загрузку");

  try {
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const end = Math.min(offset + chunkSize, file.size);
      const slice = file.slice(offset, end);
      await requestWithProgress(
        "POST",
        `/api/admin/upload/chunk?step=part&offset=${offset}`,
        slice,
        { "x-upload-token": token, "Content-Type": "application/octet-stream" },
        (pct) => onProgress?.(Math.min(99, Math.round(((offset + (pct / 100) * (end - offset)) / file.size) * 100))),
      );
      onProgress?.(Math.min(99, Math.round((end / file.size) * 100)));
    }
    const thumb = meta.thumb ? await blobToDataUrl(meta.thumb) : "";
    const result = await requestJson("/api/admin/upload/chunk?step=finish", {
      meta: { width: meta.width, height: meta.height, duration: meta.duration },
      thumb,
    }, token);
    onProgress?.(100);
    return result as UploadResult;
  } catch (e) {
    await requestJson("/api/admin/upload/chunk?step=abort", {}, token).catch(() => {});
    throw e;
  }
}
