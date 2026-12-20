import { NextRequest, NextResponse } from "next/server";
import { checkPassword, setSessionCookie, clearSessionCookie, isAdmin } from "@/lib/auth";


export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const password = String(body?.password || "");
  if (!checkPassword(password)) {
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }
  await setSessionCookie();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}

export async function GET() {
  return NextResponse.json({ authenticated: await isAdmin() });
}
