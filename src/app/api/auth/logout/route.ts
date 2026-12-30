import { NextResponse } from "next/server";
import { clearSessionCookie, deleteSessionByToken, SESSION_COOKIE_NAME, verifyCsrfOrigin } from "@/lib/auth";

export async function POST(request: Request) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (match) {
    const token = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    await deleteSessionByToken(token).catch(() => {});
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
