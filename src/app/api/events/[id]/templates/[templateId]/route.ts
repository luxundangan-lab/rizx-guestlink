import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { analyzeTemplate } from "@/lib/template";
import { handleApiError } from "@/lib/http";

const patchTemplateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  body: z.string().min(1).max(4000).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; templateId: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id, templateId } = await context.params;
    const event = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const existing = await prisma.messageTemplate.findFirst({
      where: { id: templateId, eventId: event.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = patchTemplateSchema.parse(body);

    const analysis = parsed.body !== undefined ? analyzeTemplate(parsed.body) : analyzeTemplate(existing.body);
    if (analysis.unknownPlaceholders.length > 0) {
      return NextResponse.json(
        {
          error: `Placeholder tidak dikenal: ${analysis.unknownPlaceholders.map((p) => `{${p}}`).join(", ")}.`,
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

    const template = await prisma.messageTemplate.update({
      where: { id: existing.id },
      data: {
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.body !== undefined ? { body: parsed.body } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
      },
    });

    return NextResponse.json({
      template,
      warnings: analysis.hasLinkPlaceholder ? [] : ["MISSING_LINK_PLACEHOLDER"],
      analysis,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui template.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; templateId: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id, templateId } = await context.params;
    const event = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const count = await prisma.messageTemplate.count({ where: { eventId: event.id } });
    if (count <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada satu template pesan pada setiap acara." },
        { status: 400 },
      );
    }

    const target = await prisma.messageTemplate.findFirst({
      where: { id: templateId, eventId: event.id },
    });
    if (!target) {
      return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
    }

    await prisma.messageTemplate.delete({ where: { id: target.id } });

    if (target.isActive) {
      const nextTemplate = await prisma.messageTemplate.findFirst({
        where: { eventId: event.id },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      });
      if (nextTemplate) {
        await prisma.messageTemplate.update({
          where: { id: nextTemplate.id },
          data: { isActive: true },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus template.");
  }
}
