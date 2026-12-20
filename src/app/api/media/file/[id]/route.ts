import { NextRequest, NextResponse } from "next/server";
import { getMedia } from "@/lib/db";
import { getObjectStream, getObjectStat, getPartialObject } from "@/lib/minio";
import { Readable } from "node:stream";


function sanitizeFilename(name: string) {
  return name.replace(/[\\/"\r\n;]+/g, "_").slice(0, 200) || "file";
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const item = getMedia(id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let stat;
  try {
    stat = await getObjectStat(item.object_key);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const size = Number(stat.size ?? item.size ?? 0);
  const contentType = item.mime || String(stat.metaData?.["content-type"] || "application/octet-stream");
  const range = request.headers.get("range");
  const download = request.nextUrl.searchParams.get("download") === "1";
  const disposition = `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(sanitizeFilename(item.filename))}`;

  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!match) {
      return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= size || end >= size || start > end) {
      return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const length = end - start + 1;
    const stream = await getPartialObject(item.object_key, start, length);
    return new NextResponse(Readable.toWeb(stream as unknown as Readable) as unknown as BodyInit, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(length),
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Content-Disposition": disposition,
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  const stream = await getObjectStream(item.object_key);
  return new NextResponse(Readable.toWeb(stream as unknown as Readable) as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      "Content-Disposition": disposition,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
