import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { analyzeTemplate } from "@/lib/template";
import { handleApiError } from "@/lib/http";

const saveTemplateSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Nama template wajib diisi.").max(60),
  body: z.string().min(1, "Isi pesan tidak boleh kosong.").max(4000),
  isActive: z.boolean().optional(),
});

export async function GET(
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

    const templates = await prisma.messageTemplate.findMany({
      where: { eventId: event.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err, "Gagal memuat template pesan.");
  }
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

    const body = await request.json();
    const parsed = saveTemplateSchema.parse(body);
    const analysis = analyzeTemplate(parsed.body);

    if (analysis.unknownPlaceholders.length > 0) {
      return NextResponse.json(
        {
          error: `Placeholder tidak dikenal: ${analysis.unknownPlaceholders.map((p) => `{${p}}`).join(", ")}. Gunakan hanya {link}, {nama}, atau {kota}.`,
          analysis,
        },
        { status: 400 },
      );
    }

    if (parsed.isActive) {
      await prisma.messageTemplate.updateMany({
        where: { eventId: event.id },
        data: { isActive: false },
      });
    }

    let template;
    if (parsed.id) {
      const existing = await prisma.messageTemplate.findFirst({
        where: { id: parsed.id, eventId: event.id },
      });
      if (!existing) {
        return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
      }
      template = await prisma.messageTemplate.update({
        where: { id: existing.id },
        data: {
          name: parsed.name,
          body: parsed.body,
          ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
        },
      });
    } else {
      template = await prisma.messageTemplate.create({
        data: {
          eventId: event.id,
          name: parsed.name,
          body: parsed.body,
          isDefault: false,
          isActive: parsed.isActive ?? false,
        },
      });
    }

    return NextResponse.json({
      template,
      warnings: analysis.hasLinkPlaceholder ? [] : ["MISSING_LINK_PLACEHOLDER"],
      analysis,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan template pesan.");
  }
}
