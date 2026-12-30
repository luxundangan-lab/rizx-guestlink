import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth } from "@/lib/auth";
import { encryptToken, generateSecureToken, sha256 } from "@/lib/crypto";
import { guessGuestColumnMapping, parseImportSpreadsheet } from "@/lib/csv";
import { normalizeWhatsAppNumber } from "@/lib/phone";
import { handleApiError } from "@/lib/http";

export const runtime = "nodejs";

interface PreviewRow {
  rowNumber: number;
  fullName: string;
  rawPhone: string;
  normalizedPhone: string | null;
  location: string;
  notes: string;
  status: "VALID" | "DUPLICATE_EXISTING" | "DUPLICATE_IN_FILE" | "INVALID";
  reason?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const event = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Gunakan multipart/form-data untuk upload file." }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File CSV/XLSX wajib dipilih." }, { status: 400 });
    }

    const mode = String(formData.get("mode") || "preview").toLowerCase();
    const includeDuplicates = String(formData.get("includeDuplicates") || "false") === "true";

    const buffer = Buffer.from(await file.arrayBuffer());
    let parsed: { headers: string[]; rows: string[][] };
    try {
      parsed = await parseImportSpreadsheet(buffer, file.name);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "File tidak dapat dibaca." },
        { status: 400 },
      );
    }

    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return NextResponse.json({ error: "File kosong atau tidak memiliki baris data." }, { status: 400 });
    }

    const guessed = guessGuestColumnMapping(parsed.headers);
    const parseOptIndex = (val: FormDataEntryValue | null, fallback: number | null): number | null => {
      if (val === null) return fallback;
      const str = String(val).trim();
      if (str === "" || str === "none" || str === "-1") return null;
      const n = Number(str);
      return Number.isInteger(n) && n >= 0 && n < parsed.headers.length ? n : fallback;
    };

    const nameColumn = parseOptIndex(formData.get("nameColumn"), guessed.nameColumn) ?? 0;
    const phoneColumn = parseOptIndex(formData.get("phoneColumn"), guessed.phoneColumn);
    const locationColumn = parseOptIndex(formData.get("locationColumn"), guessed.locationColumn);
    const notesColumn = parseOptIndex(formData.get("notesColumn"), guessed.notesColumn);

    const existingGuests = await prisma.guest.findMany({
      where: { eventId: event.id, status: "ACTIVE" },
      select: { fullName: true, whatsappNumber: true },
    });

    const existingPhones = new Set(
      existingGuests.map((g) => g.whatsappNumber).filter((p): p is string => Boolean(p)),
    );
    const existingNames = new Set(existingGuests.map((g) => g.fullName.trim().toLowerCase()));
    const seenPhonesInFile = new Set<string>();
    const seenNamesInFile = new Set<string>();

    const previewRows: PreviewRow[] = parsed.rows.map((row, index) => {
      const rowNumber = index + 2; // +1 header, +1 1-indexed
      const fullName = (row[nameColumn] ?? "").trim();
      const rawPhone = phoneColumn !== null ? (row[phoneColumn] ?? "").trim() : "";
      const location = locationColumn !== null ? (row[locationColumn] ?? "").trim() : "";
      const notes = notesColumn !== null ? (row[notesColumn] ?? "").trim() : "";

      if (!fullName) {
        return {
          rowNumber,
          fullName: "",
          rawPhone,
          normalizedPhone: null,
          location,
          notes,
          status: "INVALID",
          reason: "Nama tamu wajib diisi.",
        };
      }

      const phoneCheck = normalizeWhatsAppNumber(rawPhone);
      if (!phoneCheck.valid) {
        return {
          rowNumber,
          fullName,
          rawPhone,
          normalizedPhone: null,
          location,
          notes,
          status: "INVALID",
          reason: phoneCheck.error || "Nomor WhatsApp tidak valid.",
        };
      }

      const normPhone = phoneCheck.normalized;
      const lowerName = fullName.toLowerCase();

      if (normPhone && existingPhones.has(normPhone)) {
        return {
          rowNumber,
          fullName,
          rawPhone,
          normalizedPhone: normPhone,
          location,
          notes,
          status: "DUPLICATE_EXISTING",
          reason: "Nomor WhatsApp sudah ada di daftar tamu acara ini.",
        };
      }
      if (!normPhone && existingNames.has(lowerName)) {
        return {
          rowNumber,
          fullName,
          rawPhone,
          normalizedPhone: null,
          location,
          notes,
          status: "DUPLICATE_EXISTING",
          reason: "Nama tamu sudah ada di daftar tamu acara ini.",
        };
      }
      if (normPhone && seenPhonesInFile.has(normPhone)) {
        return {
          rowNumber,
          fullName,
          rawPhone,
          normalizedPhone: normPhone,
          location,
          notes,
          status: "DUPLICATE_IN_FILE",
          reason: "Nomor WhatsApp duplikat di dalam file.",
        };
      }
      if (!normPhone && seenNamesInFile.has(lowerName)) {
        return {
          rowNumber,
          fullName,
          rawPhone,
          normalizedPhone: null,
          location,
          notes,
          status: "DUPLICATE_IN_FILE",
          reason: "Nama tamu duplikat di dalam file.",
        };
      }

      if (normPhone) seenPhonesInFile.add(normPhone);
      seenNamesInFile.add(lowerName);

      return {
        rowNumber,
        fullName,
        rawPhone,
        normalizedPhone: normPhone,
        location,
        notes,
        status: "VALID",
      };
    });

    const summary = {
      totalRows: previewRows.length,
      validCount: previewRows.filter((r) => r.status === "VALID").length,
      duplicateCount: previewRows.filter(
        (r) => r.status === "DUPLICATE_EXISTING" || r.status === "DUPLICATE_IN_FILE",
      ).length,
      invalidCount: previewRows.filter((r) => r.status === "INVALID").length,
    };

    if (mode !== "commit") {
      return NextResponse.json({
        headers: parsed.headers,
        mapping: { nameColumn, phoneColumn, locationColumn, notesColumn },
        summary,
        rows: previewRows.slice(0, 200),
      });
    }

    const toInsert = previewRows.filter(
      (r) =>
        r.status === "VALID" ||
        (includeDuplicates && (r.status === "DUPLICATE_EXISTING" || r.status === "DUPLICATE_IN_FILE")),
    );

    if (toInsert.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada baris valid untuk diimpor.", summary, importedCount: 0 },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const row of toInsert) {
        const rawToken = generateSecureToken(24);
        await tx.guest.create({
          data: {
            eventId: event.id,
            fullName: row.fullName,
            whatsappNumber: row.normalizedPhone,
            location: row.location || null,
            notes: row.notes || null,
            status: "ACTIVE",
            tokens: {
              create: {
                tokenHash: sha256(rawToken),
                tokenCiphertext: encryptToken(rawToken),
              },
            },
          },
        });
      }
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "GUESTS_IMPORTED",
      entityType: "Event",
      entityId: event.id,
      metadata: {
        filename: file.name,
        importedCount: toInsert.length,
        invalidCount: summary.invalidCount,
        duplicateCount: summary.duplicateCount,
      },
    });

    return NextResponse.json({
      importedCount: toInsert.length,
      skippedDuplicates: includeDuplicates ? 0 : summary.duplicateCount,
      invalidCount: summary.invalidCount,
      failedRows: previewRows.filter((r) => r.status === "INVALID").slice(0, 100),
      summary,
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengimpor file tamu.");
  }
}
