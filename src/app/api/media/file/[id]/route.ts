import { NextRequest, NextResponse } from "next/server";
import { getMedia } from "@/lib/db";
import { getObjectStat, getObjectStream, getPartialObject } from "@/lib/minio";


function parseRange(range: string | null, size: number) {
  if (!range || !range.startsWith("bytes=")) return null;
  const [startStr, endStr] = range.replace("bytes=", "").split("-");
  const start = startStr ? parseInt(startStr, 10) : 0;
  const end = endStr ? parseInt(endStr, 10) : size - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end < start || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const item = await getMedia(id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stat = await getObjectStat(item.object_key);
  const size = stat.size;
  const contentType = item.mime || stat.metaData?.["content-type"] || "application/octet-stream";
  const range = parseRange(request.headers.get("range"), size);
  const download = request.nextUrl.searchParams.get("download") === "1";

  const baseHeaders: Record<string, string> = {
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Cache-Control": "private, max-age=3600",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(item.filename || item.id)}`,
  };

  if (range) {
    const length = range.end - range.start + 1;
    const stream = await getPartialObject(item.object_key, range.start, length);
    return new NextResponse(stream as any, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
        "Content-Length": String(length),
      },
    });
  }

  const stream = await getObjectStream(item.object_key);
  return new NextResponse(stream as any, {
    status: 200,
    headers: { ...baseHeaders, "Content-Length": String(size) },
  });
}
