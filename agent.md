# Project Guidelines: Sistem Informasi & Absensi GenBI Purwokerto

## Konteks Proyek
Aplikasi web PWA (Progressive Web App) untuk absensi, tracking keaktifan, laporan medsos, prestasi, kesibukan, dan rapor evaluasi anggota GenBI komisariat UMP, UIN Saizu, dan Unsoed (KPwBI Purwokerto). Data tiap kampus terpisah.

## Tech Stack
- Framework: Next.js (App Router) + TypeScript
- Styling: Tailwind CSS + Lucide Icons
- Database: MariaDB/MySQL (Drizzle ORM); file unggahan disimpan di disk server, path-nya di database
- Hosting: Hostinger Node.js web app
- Fitur Tambahan: html5-qrcode (QR Scanner), qrcode.react (QR Generator), xlsx (Export Excel), jspdf/react-to-print (Cetak Rapor PDF)

## Standar Desain & Responsivitas
- Gunakan pendekatan **Mobile-First** (mirip aplikasi native saat dibuka di HP dengan Bottom Navigation Bar untuk Anggota).
- Pada layar desktop/tablet, gunakan Sidebar Navigation yang bersih, terutama untuk halaman Admin Panel.
- Gunakan Bahasa Indonesia secara konsisten pada seluruh antarmuka (UI).
- Skema warna: Biru Tua BI (#003366), Biru GenBI (#0066B3), latar bersih (#F8FAFC), dengan kontras teks yang mudah dibaca.
- Wajib mendukung PWA (`manifest.json` & tombol "Instal Aplikasi").

## Aturan Keamanan & Kerja Agen
- Selalu buat rencana implementasi (*Implementation Plan*) sebelum menulis kode fitur baru.
- Jangan pernah menaruh API Key rahasia secara langsung di kode; selalu gunakan `.env.local`.
- Pastikan validasi role (`member`, `admin`, `super_admin`) diterapkan di sisi server (`src/server/services/`); browser tidak pernah mengakses database langsung.
- Setelah menyelesaikan sebuah halaman, uji tampilannya di viewport mobile (390px) dan desktop (1280px).
