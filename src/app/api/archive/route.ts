import { NextRequest, NextResponse } from "next/server";
import { ZipArchive, type Archiver } from "archiver";
import { PassThrough, Readable } from "node:stream";
import { getMedia, listAllMedia } from "@/lib/db";
import { getObjectStream } from "@/lib/minio";


type Item = { id: string; filename: string; object_key: string; kind: string };

function sanitizeFilename(name: string) {
  return name.replace(/[\\/"\r\n;]+/g, "_").slice(0, 200) || "file";
}

async function resolveItems(request: NextRequest): Promise<{ items: Item[]; name: string }> {
  const url = request.nextUrl;
  const all = url.searchParams.get("all");

  if (all === "photos" || all === "videos" || all === "all") {
    const media = listAllMedia().filter((m) => (all === "all" ? true : m.kind === (all === "photos" ? "photo" : "video")));
    return { items: media, name: all === "all" ? "wedding-media.zip" : all === "photos" ? "wedding-photos.zip" : "wedding-videos.zip" };
  }

  let ids: string[] = [];
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = await request.json().catch(() => ({}));
    ids = Array.isArray(body?.ids) ? body.ids.map(String) : [];
  } else {
    const form = await request.formData().catch(() => null);
    if (form) {
      ids = form.getAll("id").map(String).filter(Boolean);
      // also support old format file=photos/name
      if (ids.length === 0) {
        const legacy = form.getAll("file").map(String);
        // legacy not supported with minio IDs; ignore
        void legacy;
      }
    }
  }

  const items: Item[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const m = getMedia(id);
    if (!m) continue;
    seen.add(id);
    items.push(m);
  }
  return { items, name: items.length === 1 ? sanitizeFilename(items[0].filename) + ".zip" : "wedding-selection.zip" };
}

async function appendObject(archive: Archiver, item: Item, used: Map<string, number>) {
  let name = sanitizeFilename(item.filename);
  const n = (used.get(name) || 0) + 1;
  used.set(name, n);
  if (n > 1) {
    const dot = name.lastIndexOf(".");
    name = dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
  }
  const stream = await getObjectStream(item.object_key);
  archive.append(stream as unknown as Readable, { name });
}

export async function GET(request: NextRequest) {
  return handle(request);
}
export async function POST(request: NextRequest) {
  return handle(request);
}

async function handle(request: NextRequest) {
  const { items, name } = await resolveItems(request);
  if (items.length === 0) {
    return NextResponse.json({ error: "No files selected" }, { status: 400 });
  }

  // For a single item download directly? No, keep zip behavior consistent. 
  // But also allow single-file direct download via /api/media/file/[id]?download=1
  const archive = new ZipArchive({ store: true }); // media is already compressed
  const body = new PassThrough();
  archive.on("warning", (err) => console.warn("[archive]", err));
  archive.on("error", (err) => {
    console.error("[archive]", err);
    body.destroy(err);
  });
  archive.pipe(body);

  (async () => {
    const used = new Map<string, number>();
    for (const item of items) {
      try {
        await appendObject(archive, item, used);
      } catch (e) {
        console.error("[archive] skip", item.object_key, e);
      }
    }
    await archive.finalize();
  })().catch((err) => {
    console.error("[archive] fatal", err);
    body.destroy(err);
  });

  return new NextResponse(Readable.toWeb(body) as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
