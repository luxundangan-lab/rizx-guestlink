# Traceability Matrix — RIZX GUESTLINK

Dokumen ini memetakan setiap requirement pada PRD v1.0 (`FR-01` s.d. `FR-14`) ke Screen, Data Model, API Endpoint, dan Automated Test, beserta keputusan Section 18 yang telah disepakati.

## Keputusan Produk (PRD Bagian 18 — Resolved)

| # | Pertanyaan | Keputusan Final |
|---|---|---|
| 1 | Model akun & workspace | **Single organization** (`Organization`) mengelola banyak acara dengan role `OWNER` dan `STAFF` (RBAC server-side). |
| 2 | Nomor WhatsApp tamu | **Opsional** saat menambah tamu. Tersedia fallback inline untuk mengisi nomor atau menyalin pesan/link. |
| 3–5 | Cakupan halaman publik & mode link | Fokus inti: **mengirim tautan undangan & pesan acara personal ke tujuan siapa via WhatsApp**. Tiap acara mendukung `EXTERNAL_URL` (mis. URL Levigo + `?to=<nama>`) dan `BUILTIN_GUESTBOOK` (`/i/<token>` ringan berisi info acara, RSVP, dan buku ucapan). |
| 6 | WhatsApp Business API | Out of scope MVP. MVP menggunakan click-to-chat resmi (`https://wa.me/{number}?text=...`) dan hanya mencatat status **"WA Dibuka"**, bukan bukti terkirim/dibaca. |
| 7 | Nama produk | Tetap **RIZX GUESTLINK**. |
| Stack | Database lokal | Next.js (App Router) + TypeScript + Tailwind CSS + **Prisma v6 + SQLite** (`file:./dev.db`) agar langsung jalan lokal tanpa kredensial cloud, siap migrasi ke PostgreSQL/Supabase. |

## Matriks Traceability (`FR-01` – `FR-14`)

| ID | Requirement | Priority | Screen | Entitas Database | API Endpoint | Test / Verifikasi |
|---|---|---|---|---|---|---|
| FR-01 | Login/logout server-side session | Must | `/login`, `DashboardShell` | `User`, `Session` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | `tests/security-and-api.test.ts` + Smoke check |
| FR-02 | Membuat acara (draft + 3 template default) | Must | `/events`, `CreateEventWizard` | `Event`, `MessageTemplate`, `AuditLog` | `POST /api/events`, `GET /api/events`, `PATCH /api/events/[id]` | `tests/security-and-api.test.ts` |
| FR-03 | Publish / unpublish / archive acara | Must | `/events/[id]` | `Event`, `AuditLog` | `POST /api/events/[id]/publish`, `DELETE /api/events/[id]` | `tests/security-and-api.test.ts` |
| FR-04 | Kelola template pesan & placeholder | Must | `/events/[id]/messages` | `MessageTemplate` | `GET/POST /api/events/[id]/templates`, `PATCH/DELETE /api/events/[id]/templates/[templateId]` | `tests/template.test.ts` |
| FR-05 | Tambah/edit/arsip tamu | Must | `/events/[id]/guests` | `Guest`, `GuestInvitationToken`, `AuditLog` | `GET/POST /api/events/[id]/guests`, `PATCH/DELETE /api/guests/[id]` | `tests/security-and-api.test.ts` |
| FR-06 | Import CSV/XLSX + mapping + preview + validasi | Must | `ImportGuestsModal` | `Guest`, `GuestInvitationToken`, `AuditLog` | `POST /api/events/[id]/guests/import`, `GET .../import-template` | `tests/csv.test.ts` |
| FR-07 | Link personal (token hash + ciphertext / external query) | Must | `/events/[id]/guests`, `/i/[token]` | `GuestInvitationToken` | `POST /api/events/[id]/guests`, `GET /api/public/invitations/[token]` | `tests/template.test.ts`, `tests/security-and-api.test.ts` |
| FR-08 | Tombol WhatsApp membuka `wa.me` personal (no delivery claim) | Must | `/events/[id]/guests`, `BulkShareDrawer` | `ShareEvent` | `POST /api/guests/[id]/share` | `tests/phone.test.ts`, `tests/template.test.ts`, `tests/security-and-api.test.ts` |
| FR-09 | Tamu mengisi/memperbarui RSVP publik | Must | `/i/[token]` | `Rsvp` | `POST /api/public/invitations/[token]/rsvp` | `tests/security-and-api.test.ts` |
| FR-10 | Tamu mengirim ucapan publik (sanitized + rate-limited) | Must | `/i/[token]` | `GuestbookMessage` | `POST /api/public/invitations/[token]/messages` | `tests/security-and-api.test.ts` |
| FR-11 | Filter/cari RSVP & moderasi ucapan | Must | `/events/[id]/responses` | `Rsvp`, `GuestbookMessage`, `AuditLog` | `GET /api/events/[id]/responses`, `PATCH/DELETE /api/messages/[id]` | `tests/security-and-api.test.ts` |
| FR-12 | Export CSV aman (formula-injection mitigation) | Should | `/reports`, `/events/[id]/responses` | `Guest`, `Rsvp`, `GuestbookMessage` | `GET /api/events/[id]/export?type=guests\|responses` | `tests/csv.test.ts`, `tests/security-and-api.test.ts` |
| FR-13 | Pengaturan bahasa (`id` / `en`) | Should | Topbar, `/settings`, `/login` | `User` | `PATCH /api/auth/preferences` | UI i18n dictionary (`src/lib/i18n/*`) |
| FR-14 | RBAC `OWNER` vs `STAFF` server-side | Must | `/settings`, `/events/[id]` | `User`, `AuditLog` | `PATCH /api/settings`, `POST/PATCH /api/settings/members`, `DELETE /api/events/[id]`, `DELETE /api/messages/[id]` | `tests/security-and-api.test.ts` |

## Catatan Migrasi Produksi (SQLite → PostgreSQL / Supabase / Vercel)

1. Ubah `provider = "sqlite"` menjadi `provider = "postgresql"` pada `prisma/schema.prisma`.
2. Atur `DATABASE_URL` ke PostgreSQL connection string (mis. Supabase) dan `APP_SECRET` acak 32+ byte.
3. Set `NEXT_PUBLIC_SHOW_DEMO_HINT="false"` di produksi dan jangan jalankan `prisma/seed.ts` di produksi.
4. Untuk skala multi-instance, pindahkan rate limiter (`src/lib/rate-limit.ts`) ke Redis/Upstash.
