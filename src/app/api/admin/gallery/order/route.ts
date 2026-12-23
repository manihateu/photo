import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { setGalleryOrder } from "@/lib/db";

export async function PATCH(request: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.order)) {
    return NextResponse.json({ error: "order must be an array" }, { status: 400 });
  }
  const order = body.order.map(String).filter((k: string) => k.startsWith("group:") || k.startsWith("single:"));
  await setGalleryOrder(order);
  return NextResponse.json({ ok: true });
}
