# Portal GenBI Purwokerto

PWA absensi, tracking keaktifan, laporan media sosial, prestasi, dan rapor anggota GenBI komisariat UMP, UIN Saizu, dan Unsoed.

Next.js 16, React 19, Tailwind CSS 4, MariaDB/MySQL (Drizzle ORM).

## Menjalankan di lokal

1. Database MariaDB 11.8, misalnya dengan podman:

   ```bash
   podman run -d --name genbi-mariadb -p 127.0.0.1:33066:3306 \
     -e MARIADB_RANDOM_ROOT_PASSWORD=1 -e MARIADB_DATABASE=genbi \
     -e MARIADB_USER=genbi -e MARIADB_PASSWORD=<password> \
     -v genbi-mariadb-data:/var/lib/mysql docker.io/library/mariadb:11.8
   ```

   Setelah komputer dinyalakan ulang: `podman start genbi-mariadb`.

2. `cp .env.example .env.local`, isi `DB_*` dan `UPLOAD_DIR`.
3. `npm install`, `npm run db:migrate`, `npm run db:seed`.
4. `npm run dev`, daftar akun di `/register`, lalu `npm run admin:super -- <NIM>`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run build` | build produksi sekaligus cek tipe |
| `npm run lint` | eslint |
| `npm test` | tes hak akses dan skor |
| `npm run db:generate` | buat migrasi setelah mengubah `src/db/schema.ts` |

`npm test` memakai database `genbi_test` (isinya dihapus setiap dijalankan). Buat sekali saja dan beri hak akses ke pengguna database.

## Deploy (Hostinger Node.js web app)

- Setiap push ke `main` di-deploy otomatis setelah GitHub dihubungkan di hPanel.
- Migrasi dan data awal berjalan sendiri saat server menyala (`src/instrumentation.ts`).
- Isi environment variables sesuai `.env.example`. `UPLOAD_DIR` harus di luar `hbuilds/` dan `public_html`.
- Super Admin pertama: daftar lewat `/register`, isi `SUPER_ADMIN_NIM`, lalu restart aplikasi.

## Peran per kampus

| Peran | Cakupan |
|---|---|
| Super Admin pusat (`super_admin` tanpa kampus) | semua kampus, nama ketua, data gabungan |
| Ketua komisariat (`super_admin` berkampus) | fakultas/prodi, divisi, medsos, bobot nilai, dan anggota kampusnya |
| Admin | kegiatan, anggota, validasi, pengumuman kampusnya |

Registrasi sebuah kampus baru terbuka setelah fakultas/prodinya diisi di **Panel Admin → Kelola Kampus**.

## Login

Anggota masuk dengan **NIM atau email kampus** ditambah PIN. Login Google opsional:

1. Di Google Cloud Console buat OAuth client bertipe *Web application* dengan redirect URI
   `{APP_URL}/api/auth/google/callback`.
2. Isi `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (di hosting: environment variables, lalu deploy ulang).
3. Anggota menautkan Google sekali dari menu **Profil**; email Google harus sama dengan email kampusnya.
4. Bila anggota belum punya foto profil, foto akun Google-nya disalin saat menautkan atau masuk dengan Google.

Akun pusat mengganti emailnya sendiri lewat **Profil → Email Akun** (dikonfirmasi PIN, boleh email apa pun).
Email akun lain diubah admin kampus atau pusat lewat **Data Anggota**.

Akun pusat boleh lebih dari satu: **Admin → Data Anggota → Jadikan Pusat** / **Cabut Pusat** (hanya oleh pusat,
dikonfirmasi PIN, tidak bisa untuk akun sendiri).

Bila GPS anggota bermasalah, Ketua (untuk kampusnya) atau akun pusat bisa mencatat kehadiran lewat
**Admin → Kegiatan → daftar kehadiran → Tandai Hadir**. Alasan wajib diisi dan nama pencatat disimpan.

Email saja tidak cukup untuk masuk lewat Google, karena email saat registrasi belum dibuktikan milik pendaftar.

## Notifikasi

Notifikasi tampil di lonceng aplikasi dan, bila diaktifkan anggota, sebagai notifikasi HP (Web Push).
Hasil validasi yang **disetujui** hanya masuk lonceng; yang **ditolak** juga dikirim ke HP.
Kunci VAPID dibuat otomatis dan disimpan di database. Di iPhone, notifikasi HP hanya bekerja bila portal
sudah dipasang ke layar utama (iOS 16.4+).

Pengingat otomatis (kegiatan 1 jam sebelum dimulai dan 30 menit sebelum ditutup; laporan medsos tanggal
25 dan 28 pukul 09.00 WIB) memerlukan cron setiap 15 menit:

```bash
curl -s https://alamat-portal-anda/api/cron/pengingat
```
