import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function getAppOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  try {
    const url = new URL(request.url);
    return `${url.protocol}//${url.host}`;
  } catch {
    return "http://localhost:3000";
  }
}

export function handleApiError(err: unknown, fallback = "Terjadi kesalahan pada server."): NextResponse {
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return NextResponse.json(
      {
        error: first?.message || "Input tidak valid.",
        issues: err.errors.map((e) => ({ path: e.path.join("."), message: e.message })),
      },
      { status: 400 },
    );
  }
  console.error("[API ERROR]", err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}
