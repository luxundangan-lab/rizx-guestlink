import { PrismaClient } from "@prisma/client";
import { encryptToken, generateSecureToken, hashPassword, sha256 } from "../src/lib/crypto";
import { DEFAULT_TEMPLATES } from "../src/lib/template";

const prisma = new PrismaClient();

async function ensureGuestWithToken(params: {
  eventId: string;
  fullName: string;
  whatsappNumber: string | null;
  location: string | null;
  notes?: string | null;
}) {
  const existing = await prisma.guest.findFirst({
    where: { eventId: params.eventId, fullName: params.fullName, status: "ACTIVE" },
    include: { tokens: true },
  });
  if (existing) return existing;

  const rawToken = generateSecureToken(24);
  return prisma.guest.create({
    data: {
      eventId: params.eventId,
      fullName: params.fullName,
      whatsappNumber: params.whatsappNumber,
      location: params.location,
      notes: params.notes ?? null,
      status: "ACTIVE",
      tokens: {
        create: {
          tokenHash: sha256(rawToken),
          tokenCiphertext: encryptToken(rawToken),
        },
      },
    },
    include: { tokens: true },
  });
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
    console.error("Refusing to run demo seed in production. Set ALLOW_PROD_SEED=true to override.");
    process.exit(1);
  }

  // 1. Organization
  let org = await prisma.organization.findFirst({
    where: { name: "RIZX Studio Events" },
  });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: "RIZX Studio Events",
        defaultLocale: "id",
      },
    });
  }

  // 2. Demo Users (OWNER & STAFF)
  const owner = await prisma.user.upsert({
    where: { email: "owner@rizxguestlink.local" },
    update: { name: "Rizky Pratama", role: "OWNER", isActive: true },
    create: {
      organizationId: org.id,
      email: "owner@rizxguestlink.local",
      name: "Rizky Pratama",
      passwordHash: hashPassword("Owner123!"),
      role: "OWNER",
      locale: "id",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "staff@rizxguestlink.local" },
    update: { name: "Siti Rahma", role: "STAFF", isActive: true },
    create: {
      organizationId: org.id,
      email: "staff@rizxguestlink.local",
      name: "Siti Rahma",
      passwordHash: hashPassword("Staff123!"),
      role: "STAFF",
      locale: "id",
      isActive: true,
    },
  });

  // 3. Event 1: Built-in Guestbook Mode
  let event1 = await prisma.event.findUnique({ where: { publicSlug: "pernikahan-rizky-nadia" } });
  if (!event1) {
    event1 = await prisma.event.create({
      data: {
        organizationId: org.id,
        title: "Pernikahan Rizky & Nadia",
        hostNames: "Rizky Pratama & Nadia Kusuma",
        categoryIcon: "heart",
        eventDate: "2027-02-14",
        startTime: "09:00",
        endTime: "14:00",
        venueName: "Balai Kartini Jakarta",
        venueAddress: "Jl. Gatot Subroto Kav. 37, Jakarta Selatan",
        description:
          "Akad nikah pukul 09.00 WIB dilanjutkan resepsi pukul 11.00 - 14.00 WIB. Kehadiran dan doa restu Anda sangat berarti bagi kami. (Data demo)",
        publicSlug: "pernikahan-rizky-nadia",
        linkMode: "BUILTIN_GUESTBOOK",
        externalBaseUrl: null,
        externalGuestParam: "to",
        status: "PUBLISHED",
        rsvpEnabled: true,
        guestbookEnabled: true,
        publishedAt: new Date(),
      },
    });
  }

  const e1Templates = await prisma.messageTemplate.count({ where: { eventId: event1.id } });
  if (e1Templates === 0) {
    await prisma.messageTemplate.createMany({
      data: DEFAULT_TEMPLATES.map((tpl) => ({
        eventId: event1!.id,
        name: tpl.name,
        body: tpl.body,
        isDefault: tpl.isDefault,
        isActive: tpl.isDefault,
      })),
    });
  }

  const event1Guests = [
    { name: "Bapak Ahmad & Keluarga", phone: "6280000001001", city: "Jakarta Selatan", rsvp: "ATTENDING", shared: true, wish: "[DEMO] Barakallahu lakuma wa baraka 'alaikuma. InsyaAllah kami sekeluarga hadir." },
    { name: "Ibu Dewi Lestari", phone: "6280000001002", city: "Bandung", rsvp: "ATTENDING", shared: true, wish: "[DEMO] Selamat menempuh hidup baru Rizky & Nadia, semoga sakinah mawaddah warahmah." },
    { name: "Dr. Hendra Wijaya & Istri", phone: "6280000001003", city: "Surabaya", rsvp: "NOT_ATTENDING", shared: true, wish: "[DEMO] Mohon maaf berhalangan hadir karena tugas di luar kota. Doa terbaik selalu!" },
    { name: "Rani Puspita", phone: "6280000001004", city: "Yogyakarta", rsvp: "MAYBE", shared: true, wish: null },
    { name: "Bapak Surya Darmawan", phone: "6280000001005", city: "Tangerang", rsvp: "ATTENDING", shared: true, wish: "[DEMO] Lancar sampai hari H ya!" },
    { name: "Dina & Fajar", phone: "6280000001006", city: "Bekasi", rsvp: "ATTENDING", shared: true, wish: "[DEMO] Ikut berbahagia, sampai ketemu di Balai Kartini." },
    { name: "Keluarga Besar H. Ridwan", phone: "6280000001007", city: "Depok", rsvp: null, shared: true, wish: null },
    { name: "Arif Nugroho", phone: "6280000001008", city: "Semarang", rsvp: null, shared: false, wish: null },
    { name: "Maya Anggraini", phone: null, city: "Bogor", rsvp: null, shared: false, wish: null },
    { name: "Bapak Bambang Santoso", phone: "6280000001010", city: "Malang", rsvp: "MAYBE", shared: true, wish: null },
    { name: "Tante Rina & Om Hadi", phone: null, city: "Solo", rsvp: null, shared: false, wish: null },
    { name: "Yoga Mahendra", phone: "6280000001012", city: "Jakarta Timur", rsvp: "ATTENDING", shared: true, wish: "[DEMO] Selamat bro Rizky! Semoga langgeng selamanya." },
  ];

  for (const g of event1Guests) {
    const guest = await ensureGuestWithToken({
      eventId: event1.id,
      fullName: g.name,
      whatsappNumber: g.phone,
      location: g.city,
      notes: "Demo guest",
    });

    if (g.shared) {
      const shareCount = await prisma.shareEvent.count({ where: { guestId: guest.id } });
      if (shareCount === 0) {
        await prisma.shareEvent.create({
          data: {
            guestId: guest.id,
            channel: "WHATSAPP",
            initiatedBy: owner.id,
            outcome: "OPENED",
            note: "Demo share action",
          },
        });
      }
    }

    if (g.rsvp) {
      await prisma.rsvp.upsert({
        where: { guestId: guest.id },
        update: {},
        create: {
          guestId: guest.id,
          response: g.rsvp,
        },
      });
    }

    if (g.wish) {
      const wishCount = await prisma.guestbookMessage.count({
        where: { eventId: event1.id, guestId: guest.id },
      });
      if (wishCount === 0) {
        await prisma.guestbookMessage.create({
          data: {
            eventId: event1.id,
            guestId: guest.id,
            displayName: g.name,
            message: g.wish,
            moderationStatus: "VISIBLE",
          },
        });
      }
    }
  }

  // 4. Event 2: External URL Mode (like Levigo link personalization)
  let event2 = await prisma.event.findUnique({ where: { publicSlug: "gathering-mitra-2026" } });
  if (!event2) {
    event2 = await prisma.event.create({
      data: {
        organizationId: org.id,
        title: "Silaturahmi & Gathering Mitra 2026",
        hostNames: "RIZX Studio Team",
        categoryIcon: "users",
        eventDate: "2027-03-20",
        startTime: "10:00",
        endTime: "15:00",
        venueName: "Hotel Santika Premiere",
        venueAddress: "Jl. Hayam Wuruk No. 125, Jakarta Barat",
        description:
          "Acara temu mitra tahunan dan ramah tamah. Tautan undangan mengarah ke halaman eksternal dengan parameter nama tamu otomatis. (Data demo)",
        publicSlug: "gathering-mitra-2026",
        linkMode: "EXTERNAL_URL",
        externalBaseUrl: "https://undangan.contoh-demo.invalid/gathering-2026",
        externalGuestParam: "to",
        status: "PUBLISHED",
        rsvpEnabled: true,
        guestbookEnabled: true,
        publishedAt: new Date(),
      },
    });
  }

  const e2Templates = await prisma.messageTemplate.count({ where: { eventId: event2.id } });
  if (e2Templates === 0) {
    await prisma.messageTemplate.createMany({
      data: DEFAULT_TEMPLATES.map((tpl) => ({
        eventId: event2!.id,
        name: tpl.name,
        body: tpl.body,
        isDefault: tpl.isDefault,
        isActive: tpl.isDefault,
      })),
    });
  }

  const event2Guests = [
    { name: "PT Maju Bersama", phone: "6280000002001", city: "Jakarta Pusat", shared: true },
    { name: "CV Karya Mandiri", phone: "6280000002002", city: "Bandung", shared: true },
    { name: "Bapak Antonius Gunawan", phone: "6280000002003", city: "Surabaya", shared: true },
    { name: "Ibu Ratna Sari", phone: "6280000002004", city: "Medan", shared: false },
    { name: "Tim Kreatif Nusantara", phone: "6280000002005", city: "Yogyakarta", shared: false },
    { name: "Bapak Irfan Hakim", phone: "6280000002006", city: "Makassar", shared: true },
    { name: "Ibu Nita Kusuma", phone: "6280000002007", city: "Semarang", shared: false },
    { name: "Studio Sinar Abadi", phone: null, city: "Denpasar", shared: false },
    { name: "Bapak Lukman Fauzi", phone: "6280000002009", city: "Bekasi", shared: false },
    { name: "Komunitas Digital ID", phone: "6280000002010", city: "Tangerang", shared: false },
  ];

  for (const g of event2Guests) {
    const guest = await ensureGuestWithToken({
      eventId: event2.id,
      fullName: g.name,
      whatsappNumber: g.phone,
      location: g.city,
      notes: "Demo partner",
    });

    if (g.shared) {
      const shareCount = await prisma.shareEvent.count({ where: { guestId: guest.id } });
      if (shareCount === 0) {
        await prisma.shareEvent.create({
          data: {
            guestId: guest.id,
            channel: "WHATSAPP",
            initiatedBy: owner.id,
            outcome: "OPENED",
            note: "Demo share action",
          },
        });
      }
    }
  }

  console.log("Seed completed successfully:");
  console.log(`- Organization: ${org.name}`);
  console.log(`- Users: owner@rizxguestlink.local / staff@rizxguestlink.local`);
  console.log(`- Events: ${event1.title}, ${event2.title}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
