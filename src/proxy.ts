import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Server Actions are not used in this app (all writes go through /api route handlers).
// Bots probing Next.js/RSC send bogus `Next-Action` headers such as `x`, which
// otherwise makes Next log a full stack trace for every probe. Reject them quietly.
export function proxy(request: NextRequest) {
  const actionId = request.headers.get("next-action");
  if (actionId !== null && actionId.length !== 42) {
    return new NextResponse("Invalid Server Action request.", {
      status: 400,
      headers: { "content-type": "text/plain" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*$).*)"],
};
