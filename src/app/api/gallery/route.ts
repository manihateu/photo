import { NextResponse, connection } from "next/server";
import { buildGalleryGroups } from "@/lib/gallery-data";

export async function GET() {
  await connection();
  const groups = await buildGalleryGroups();
  return NextResponse.json({ groups });
}
