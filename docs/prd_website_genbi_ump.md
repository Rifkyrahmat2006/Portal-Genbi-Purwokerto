# Product Requirements Document (PRD)
## Sistem Informasi Absensi & Tracking Keaktifan Mahasiswa — GenBI Komisariat UMP

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | Portal GenBI UMP (*OneGenBI UMP*) |
| **Organisasi** | Generasi Baru Indonesia (GenBI) Komisariat Universitas Muhammadiyah Purwokerto (KPwBI Purwokerto) |
| **Versi Dokumen** | v1.0 (MVP + Full Tracking) |
| **Platform** | Progressive Web App (PWA) — Responsif Mobile-First & Desktop |
| **Referensi Utama** | `onegenbi.site` |
| **Tech Stack Target** | Next.js (App Router, TypeScript), Tailwind CSS, MariaDB/MySQL (Drizzle ORM), Hostinger |

> **Perubahan:** portal kini melayani tiga komisariat (UMP, UIN Saizu, Unsoed) dengan data terpisah, akun pusat,
> kegiatan gabungan, dan email kampus wajib. Rincian peran ada di `README.md`. Login Google direncanakan menyusul.

---

## 1. Latar Belakang & Tujuan

Pengelolaan keaktifan penerima Beasiswa Bank Indonesia di Komisariat Universitas Muhammadiyah Purwokerto (UMP) membutuhkan sistem terpusat yang mudah diakses dari ponsel mahasiswa maupun laptop pengurus. Selama ini, pendataan absensi, laporan media sosial bulanan, data prestasi, serta evaluasi keaktifan sering tersebar di banyak *Google Form* dan *spreadsheet* terpisah.

**Tujuan Produk:**
1. Menyediakan satu portal terintegrasi berbasis **PWA** untuk absensi (QR & manual), laporan media sosial bulanan, pendataan prestasi, dan tracking kesibukan anggota.
2. Menyediakan sistem penilaian keaktifan yang transparan (skala 0–100), *leaderboard*, dan cetak **Rapor Evaluasi PDF** untuk kebutuhan pelaporan ke pengurus maupun KPwBI Purwokerto.
3. Mempermudah tugas Pengurus Inti dalam validasi anggota, pembuatan QR kegiatan, verifikasi berkas, broadcast pengumuman, polling, dan ekspor data ke Excel/CSV.

---

## 2. Peran Pengguna (*User Roles & RBAC*)

| Role (`user_role`) | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **`member`** | Mahasiswa penerima Beasiswa BI di UMP yang sudah diverifikasi. | Akses Dashboard, Scan QR/Absen Manual, kirim Laporan Medsos, input Prestasi & Kesibukan, isi Polling, lihat Leaderboard & cetak Rapor pribadi. |
| **`admin`** | Pengurus Inti / Kepala Divisi / Sekretaris GenBI UMP. | Seluruh akses `member` + Validasi pendaftar baru, CRUD Kegiatan & QR Generator, validasi Absensi/Medsos/Prestasi/Kesibukan, buat Pengumuman & Polling, Export Excel, cetak Rapor anggota. |
| **`super_admin`** | Ketua Komisariat / BPH Inti / Administrator Sistem. | Seluruh akses `admin` + Ubah Role pengguna (`member`/`admin`), nonaktifkan/hapus akun, konfigurasi bobot penilaian keaktifan, dan pengelolaan daftar akun medsos wajib. |

**Status Akun (`account_status`):**
* `pending`: Baru mendaftar, belum bisa mengakses fitur portal (hanya melihat halaman "Menunggu Persetujuan Admin").
* `active`: Sudah disetujui Admin dan dapat menggunakan seluruh fitur sesuai role.
* `inactive`: Alumni atau anggota nonaktif (akses dibatasi/read-only).
* `rejected`: Pendaftaran ditolak oleh Admin.

---

## 3. Spesifikasi Fungsional (*Feature Requirements*)

### Modul 1: Autentikasi & Registrasi (NIM + PIN)
* **Alur Registrasi Anggota:**
  * Input wajib: **NIM UMP** (unik), **Nama Lengkap**, **Fakultas** & **Program Studi** (*cascading dropdown* dari `src/data/ump_fakultas_prodi.json`), **Divisi GenBI UMP**, **Tahun Penerima/Angkatan GenBI**, **Nomor WhatsApp**, dan **PIN 6 Digit / Password**.
  * Setelah submit, akun otomatis berstatus `pending`.
* **Alur Login (NIM + PIN):**
  * Pengguna cukup memasukkan **NIM** dan **PIN/Password**.
  * *Catatan Implementasi:* Autentikasi dibuat sendiri (hash `scrypt`, sesi di database, cookie `httpOnly`, pembatasan percobaan login). Tidak memakai email.
* **Proteksi Route:**
  * Jika status `pending`, arahkan ke `/waiting-approval`.
  * Halaman `/admin/*` hanya dapat diakses oleh role `admin` dan `super_admin`.

### Modul 2: Dashboard Anggota & Pengalaman PWA
* **Header Profil Ringkas:** Foto profil, nama, NIM, prodi, divisi, dan badge status aktif.
* **Kartu Skor Keaktifan:** Menampilkan skor total saat ini (0–100), predikat keaktifan, serta ringkasan progres per komponen (Kehadiran, Medsos, Prestasi, Partisipasi).
* **Tugas Prioritas (*Action Required*):**
  * Notifikasi kegiatan hari ini yang absensinya sedang dibuka (dengan tombol cepat "Scan QR").
  * Pengingat jika laporan media sosial bulan berjalan belum disubmit atau ditolak/perlu revisi.
* **Papan Pengumuman:** Menampilkan pengumuman yang di-*pin* di paling atas, diikuti pengumuman terbaru sesuai target audiens.
* **Polling Aktif:** Kartu voting interaktif langsung dari dashboard (1 suara per anggota).
* **Kalender Kegiatan:** Tampilan kalender bulanan atau daftar agenda mendatang lengkap dengan lokasi dan status kehadiran.
* **Leaderboard:** Menampilkan 10 anggota paling aktif serta menyorot posisi peringkat pengguna yang sedang login.
* **Instalasi PWA:** Banner/tombol "Instal Aplikasi" (`manifest.json` + Service Worker) serta instruksi singkat untuk pengguna iOS Safari (*Share → Add to Home Screen*).

### Modul 3: Sistem Absensi Kegiatan (QR Code & Manual)
* **Manajemen Kegiatan (Admin):**
  * Form buat/edit kegiatan: Judul, deskripsi, kategori (`rapat`, `proker`, `kegiatan_bi`, `nasional`, `lainnya`), tanggal & jam mulai–selesai, lokasi, bobot poin, status wajib/opsional, serta target peserta (Semua Anggota / Divisi Tertentu / Anggota Spesifik).
  * **QR Code Generator:** Menghasilkan QR Code unik (`qr_token`) yang dapat ditampilkan layar penuh (*fullscreen mode*) di proyektor/HP panitia atau diunduh sebagai PNG. Admin dapat mengatur waktu kedaluwarsa QR atau me-refresh token jika diperlukan.
* **Scan QR Kehadiran (Anggota):**
  * Membuka kamera belakang melalui browser (`html5-qrcode`) untuk memindai QR panitia.
  * Sistem memvalidasi: token valid, berada dalam rentang waktu kegiatan, pengguna termasuk target peserta, dan belum pernah absen di kegiatan tersebut.
  * Jika valid, status langsung tercatat sebagai `hadir` dengan metode `qr_scan` dan langsung `approved`.
* **Absensi Manual (Anggota):**
  * Digunakan jika berhalangan hadir (`izin`/`sakit`) atau kendala kamera saat hadir (`hadir`).
  * Wajib melampirkan alasan (untuk izin/sakit) dan **upload foto bukti** (foto kegiatan/surat keterangan).
  * Status awal adalah `pending` sampai diverifikasi oleh Admin.
* **Rekap & Ekspor (Admin):**
  * Daftar peserta yang sudah hadir, izin, sakit, maupun belum absen (*alpha*).
  * Tombol **Unduh Excel (`.xlsx`) / CSV** untuk satu kegiatan atau rekap seluruh kegiatan dalam satu periode.

### Modul 4: Laporan Media Sosial Bulanan
* **Laporan Wajib Bulanan:**
  * Admin mengelola daftar akun wajib (`medsos_targets`), seperti Instagram KPwBI Purwokerto, Instagram GenBI Purwokerto, Instagram GenBI UMP, TikTok/YouTube resmi.
  * Setiap bulan (`YYYY-MM`), anggota mengunggah tangkapan layar (*screenshot*) bukti interaksi (follow, like, komentar, share/repost) untuk setiap target wajib.
* **Laporan Keaktifan Pribadi:**
  * Anggota dapat menambahkan tautan (*URL*) konten pribadi di Instagram, TikTok, LinkedIn, atau media lain yang mengangkat tema Bank Indonesia, GenBI, atau *personal branding*.
* **Validasi Admin:**
  * Admin meninjau bukti/tautan, lalu memilih `approved` atau `rejected` disertai catatan revisi agar anggota dapat mengunggah ulang.

### Modul 5: Tracking Prestasi & Kesibukan
* **Data Prestasi:**
  * Input judul prestasi/lomba, penyelenggara, tingkat (`universitas`, `kabupaten`, `provinsi`, `nasional`, `internasional`), capaian/juara, tanggal perolehan, dan upload sertifikat (JPG/PNG/PDF).
  * Perlu verifikasi Admin agar masuk dalam perhitungan skor keaktifan.
* **Data Kesibukan:**
  * Mencatat aktivitas luar organisasi seperti `magang`, `kkn`, `kerja`, `organisasi`, `pertukaran_pelajar`, atau `lainnya`, lengkap dengan instansi, rentang tanggal, deskripsi, dan surat/foto bukti.
  * Membantu pengurus memahami ketersediaan anggota saat merencanakan jadwal program kerja.

### Modul 6: Pengumuman & Polling/Voting
* **Broadcast Pengumuman:** Admin membuat pengumuman untuk seluruh anggota atau divisi tertentu, dengan opsi *pin* dan lampiran gambar/dokumen.
* **Polling/Voting:** Admin membuat pertanyaan dengan minimal 2 opsi pilihan dan tanggal tutup. Setiap anggota hanya bisa memilih 1 kali (`UNIQUE(poll_id, user_id)`).

### Modul 7: Rumus Penilaian Keaktifan & Rapor Evaluasi (Cetak PDF)
* **Formula Perhitungan Skor Keaktifan ($S_{\text{total}}$ dalam skala $0 - 100$):**

$$S_{\text{total}} = (W_k \times S_k) + (W_m \times S_m) + (W_p \times S_p) + (W_t \times S_t)$$

Dengan konfigurasi bobot default (dapat diubah oleh Super Admin pada tabel `scoring_configs`):
* $W_k = 0.40$ (**Kehadiran Kegiatan**): $S_k = \min\left(100, \frac{\text{Jumlah Hadir Disetujui}}{\text{Total Kegiatan Wajib}} \times 100\right)$
* $W_m = 0.30$ (**Laporan Medsos Bulanan**): $S_m = \min\left(100, \frac{\text{Jumlah Laporan Medsos Disetujui}}{\text{Target Laporan Periode}} \times 100\right)$
* $W_p = 0.20$ (**Prestasi & Kontribusi Pribadi**): $S_p = \min\left(100, (\text{Jumlah Prestasi Disetujui} \times 40) + (\text{Jumlah Konten Pribadi Disetujui} \times 15)\right)$
* $W_t = 0.10$ (**Partisipasi Polling & Tambahan**): $S_t = \min\left(100, \frac{\text{Jumlah Polling Diikuti}}{\text{Total Polling Periode}} \times 100\right)$

* **Predikat Keaktifan:**
  * $85 \le S_{\text{total}} \le 100$: **Sangat Aktif (A)**
  * $70 \le S_{\text{total}} < 85$: **Aktif (B)**
  * $55 \le S_{\text{total}} < 70$: **Cukup Aktif (C)**
  * $S_{\text{total}} < 55$: **Perlu Evaluasi (D)**
* **Rapor Evaluasi PDF:**
  * Halaman khusus ramah cetak (*print-friendly* / ekspor PDF) dengan Kop GenBI UMP, identitas anggota, grafik/tabel rincian skor, daftar kehadiran, daftar prestasi, dan blok pengesahan Ketua Komisariat.

---

## 4. Spesifikasi Non-Fungsional

1. **Desain Responsif (*Mobile-First*):**
   * **Mobile (`< 768px`):** Menggunakan *Bottom Navigation Bar* (Beranda, Absensi, Laporan, Prestasi, Profil) dengan tombol aksi utama Scan QR yang mudah dijangkau ibu jari (ukuran target sentuh minimal `44x44px`).
   * **Tablet & Desktop (`>= 768px`):** Menggunakan *Sidebar Navigation* di sisi kiri, tabel data lebar untuk Admin Panel, dan layout grid 2–3 kolom.
2. **Identitas Visual GenBI UMP:**
   * Warna Utama: Biru Tua BI (`#003366`), Biru GenBI (`#0066B3`), Aksen Emas/Amber (`#F59E0B`), Latar Bersih (`#F8FAFC`).
   * Bahasa Antarmuka: 100% Bahasa Indonesia formal-ramah.
3. **Optimasi Media & Performa:**
   * Kompresi gambar otomatis di sisi klien (*browser*) sebelum diunggah ke server (maksimal resolusi `1280px` dan ukuran `< 500KB` untuk foto bukti, maksimal `2MB` untuk PDF sertifikat) agar menghemat ruang disk hosting.
4. **Keamanan:**
   * Wajib HTTPS agar API Kamera (`getUserMedia`) berfungsi di Android dan iOS.
   * Setiap aksi server memeriksa sesi dan hak akses; file privat hanya disajikan setelah login.
   * Validasi role dilakukan di sisi server dan Next.js Proxy, bukan hanya menyembunyikan tombol di UI.

---

## 5. Struktur Halaman (*Sitemap* Next.js App Router)

* `/login` — Halaman masuk (NIM & PIN)
* `/register` — Pendaftaran anggota baru (Dropdown Fakultas/Prodi UMP)
* `/waiting-approval` — Status menunggu persetujuan Admin
* `/(member)/dashboard` — Beranda utama anggota
* `/(member)/absensi` — Daftar kegiatan, Scan QR, & Form Absen Manual
* `/(member)/medsos` — Laporan medsos wajib bulanan & keaktifan pribadi
* `/(member)/tracking` — Tab Prestasi & Tab Kesibukan
* `/(member)/leaderboard` — Peringkat keaktifan anggota
* `/(member)/profil` — Profil diri, ubah PIN, & Cetak Rapor Evaluasi PDF
* `/admin` — Ringkasan statistik pengurus
* `/admin/anggota` — Validasi pendaftar, kelola role & daftar anggota
* `/admin/kegiatan` — CRUD kegiatan, QR Generator fullscreen, & Export Excel absensi
* `/admin/validasi` — Antrean validasi Absen Manual, Laporan Medsos, Prestasi, & Kesibukan
* `/admin/interaksi` — Kelola Pengumuman & Polling
* `/admin/rapor` — Rekap skor semua anggota & Cetak PDF massal/individu
* `/admin/pengaturan` — Bobot skoring & target medsos wajib (khusus `super_admin`)