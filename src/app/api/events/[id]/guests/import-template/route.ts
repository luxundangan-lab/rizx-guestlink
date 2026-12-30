import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { toCsv } from "@/lib/csv";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const csv = toCsv(
    ["Nama Lengkap", "WhatsApp", "Kota", "Catatan"],
    [
      ["Bapak Ahmad & Keluarga", "081234567890", "Jakarta Selatan", "Keluarga"],
      ["Ibu Dewi Lestari", "+62 813-9876-5432", "Bandung", "Rekan Kerja"],
      ["Rani Puspita", "", "Yogyakarta", "Tanpa nomor (fallback salin)"],
    ],
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="template-tamu-rizx-guestlink.csv"',
    },
  });
}
