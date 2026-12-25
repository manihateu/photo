import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "admin_session";

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || "dev-secret-change-me-please-32chars";
  return new TextEncoder().encode(secret);
}

export async function createSession(): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, getSecret());
    return true;
  } catch {
    return false;
  }
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  return verifySession(token);
}

export async function setSessionCookie(): Promise<void> {
  const token = await createSession();
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export function checkPassword(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD || "admin";
  return password.length > 0 && password === expected;
}

export type ChunkUploadClaims = {
  purpose: "chunk-upload";
  sid: string;
  groupId: string;
  filename: string;
  mime: string;
  kind: "photo" | "video";
  size: number;
  objectKey: string;
};

export async function signUploadToken(claims: Omit<ChunkUploadClaims, "purpose">): Promise<string> {
  return new SignJWT({ ...claims, purpose: "chunk-upload" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(getSecret());
}

export async function verifyUploadToken(token: string | undefined): Promise<ChunkUploadClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.purpose !== "chunk-upload") return null;
    if (typeof payload.sid !== "string" || !/^[a-f0-9-]{36}$/i.test(payload.sid)) return null;
    if (typeof payload.groupId !== "string" || typeof payload.filename !== "string") return null;
    if (typeof payload.mime !== "string" || (payload.kind !== "photo" && payload.kind !== "video")) return null;
    if (typeof payload.size !== "number" || !Number.isFinite(payload.size) || payload.size <= 0) return null;
    if (typeof payload.objectKey !== "string" || !payload.objectKey.startsWith("groups/")) return null;
    return payload as unknown as ChunkUploadClaims;
  } catch {
    return null;
  }
}
