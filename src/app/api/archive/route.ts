import { NextRequest, NextResponse, connection } from "next/server";
import { PassThrough, Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { getMedia, listAllMedia } from "@/lib/db";
import { getObjectStream } from "@/lib/minio";


function sanitizeName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim() || "file";
}

async function buildArchive(ids: string[], all?: string | null) {
  let items = [] as Awaited<ReturnType<typeof listAllMedia>>;
  if (all === "photos" || all === "videos" || all === "all") {
    const media = await listAllMedia();
    items = media.filter((m) => (all === "all" ? true : m.kind === (all === "photos" ? "photo" : "video")));
  } else {
    const uniq = Array.from(new Set(ids)).filter(Boolean);
    const rows = await Promise.all(uniq.map((id) => getMedia(id)));
    items = rows.filter((m): m is NonNullable<typeof m> => !!m);
  }
  if (items.length === 0) {
    return NextResponse.json({ error: "No files to archive" }, { status: 404 });
  }

  const archive = new ZipArchive({ store: true });
  const out = new PassThrough();
  const webStream = Readable.toWeb(out) as unknown as ReadableStream;

  const done = (async () => {
    for (const item of items) {
      const stream = await getObjectStream(item.object_key);
      const safe = sanitizeName(item.filename || `${item.id}`);
      archive.addFile(stream as any, { name: safe, date: item.created_at ? new Date(item.created_at) : new Date() });
    }
    await archive.finalize();
  })();

  done.catch((err) => {
    console.error("archive build failed", err);
    out.destroy(err as Error);
  });
  archive.pipe(out);

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(webStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="wedding-${stamp}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: NextRequest) {
  await connection();
  const { searchParams } = new URL(request.url);
  const ids = searchParams.getAll("id");
  const all = searchParams.get("all");
  return buildArchive(ids, all);
}

export async function POST(request: NextRequest) {
  await connection();
  const body = await request.json().catch(() => ({} as any));
  const ids = Array.isArray(body?.ids) ? body.ids.map(String) : [];
  const all = typeof body?.all === "string" ? body.all : null;
  return buildArchive(ids, all);
}
