# RIZX GUESTLINK — Digital Guestbook & WhatsApp Invitation Manager

Aplikasi web responsif untuk mengelola daftar tamu, membuat pesan undangan personal (`{nama}`, `{kota}`, `{link}`), membagikan tautan undangan melalui WhatsApp (click-to-chat), serta memantau konfirmasi kehadiran (RSVP) dan ucapan tamu.

## Fitur Utama (MVP)
- **Single-Organization Auth & RBAC**: Login/logout berbasis sesi database (`HttpOnly`, `SameSite=Lax`), peran `OWNER` dan `STAFF` tervalidasi di server, plus Audit Log untuk tindakan sensitif.
- **Wizard Pembuatan Acara / Campaign**: Panel bertahap (4 langkah) untuk detail acara, template pesan WA, tamu awal opsional, dan review/publish.
- **Dua Mode Tautan Personal (`{link}`)**:
  - **External URL**: Tempel URL undangan digital yang sudah ada (mis. Levigo) + parameter query (default `?to=`).
  - **Built-in Guestbook**: Tautan personal `/i/<token>` dengan halaman publik ringan berisi detail acara, RSVP (`Hadir`/`Tidak Hadir`/`Belum Pasti`), dan buku ucapan.
- **Editor Pesan & Template**: Preset `Default`, `Muslim 1`, `Muslim 2`, template kustom, autosave, validasi placeholder, peringatan `{link}` kosong, dan preview gelembung WhatsApp langsung.
- **Manajemen Tamu & Import CSV/XLSX**: Tambah cepat inline, nomor WhatsApp opsional (fallback salin pesan/link), deteksi duplikat, mapping kolom & laporan error import, pencarian, filter, paginasi, dan arsip lembut (soft delete).
- **WhatsApp Click-to-Chat & Antrean Manual**: Membuka `https://wa.me/{nomor}?text=...` satu per satu dengan penanda jujur **"WA Dibuka"** — tanpa klaim terkirim/dibaca palsu dan tanpa otomasi ilegal.
- **RSVP, Moderasi Ucapan & Export CSV**: Ringkasan status, sembunyikan/tampilkan ucapan, hapus permanen khusus Owner, dan export CSV dengan mitigasi *formula injection*.
- **Bilingual (`ID` / `EN`)** & mobile-first responsive.

## Tech Stack
- **Next.js 15** (App Router) + **TypeScript** + **Tailwind CSS v4**
- **Prisma v6** + **SQLite** (lokal, siap migrasi ke PostgreSQL/Supabase)
- **Zod** (validasi), **ExcelJS** (parse `.xlsx`), **Lucide React** (ikon), **Node Test Runner (`node:test` via `tsx --test`)** (testing)

## Menjalankan Secara Lokal

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Konfigurasi environment**
   Salin `.env.example` menjadi `.env` (sudah dibuat otomatis untuk lokal) dan isi `APP_SECRET`.
   ```env
   DATABASE_URL="file:./dev.db"
   APP_SECRET="isi-dengan-hex-acak-64-karakter"
   NEXT_PUBLIC_APP_URL="http://localhost:3000"
   NEXT_PUBLIC_SHOW_DEMO_HINT="true"
   ```
3. **Siapkan database & seed data demo (idempotent)**
   ```bash
   npm run db:setup
   ```
4. **Jalankan development server**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

### Akun Demo (khusus lokal/dev)
- **Owner:** `owner@rizxguestlink.local` / `Owner123!`
- **Staff:** `staff@rizxguestlink.local` / `Staff123!`

> **Penting:** Data seed hanya berisi nomor sintetis (`62800000010xx`) dan ucapan berlabel `[DEMO]`. Jangan jalankan seed di environment produksi (`NODE_ENV=production`).

> **Catatan Path Windows (`#`):** `enhanced-resolve` (dipakai oleh Webpack 5 dan Tailwind v4 di Next.js) tidak mendukung karakter `#` pada path folder induk di Windows (mis. `E:\#Google\...`). Pastikan proyek dijalankan/di-build dari folder tanpa karakter `#` (contoh: `E:\Google\Antigravity\09_Broadcast WA` atau `E:\Projects\rizx-guestlink`).

## Script Pengujian & Validasi
```bash
npm run typecheck   # Validasi TypeScript
npm run lint        # ESLint
npm test            # Unit & integration tests (node:test via tsx --test)
npm run build       # Build produksi Next.js (Turbopack)
```

## Dokumentasi Terkait
- [docs/TRACEABILITY.md](./docs/TRACEABILITY.md) — Matriks traceability PRD → Screen → DB → API → Test & panduan migrasi PostgreSQL/Vercel.

## Checklist Deployment Produksi (Vercel + PostgreSQL)
1. Ganti `provider = "sqlite"` ke `"postgresql"` di `prisma/schema.prisma` dan buat migrasi.
2. Set `DATABASE_URL`, `APP_SECRET` (acak 32+ byte), `NEXT_PUBLIC_APP_URL`, dan `NEXT_PUBLIC_SHOW_DEMO_HINT="false"`.
3. Pastikan HTTPS aktif dan jadwalkan backup database berkala di provider PostgreSQL/Supabase.
