"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  nimToInternalEmail,
  normalizeWhatsapp,
  umpAcademicData,
  validateNim,
  validatePinOrPassword,
} from "@/lib/auth-helpers";
import { AuthBrandHeader } from "@/components/auth/AuthBrandHeader";

const CURRENT_YEAR = new Date().getFullYear();
const BATCH_YEARS = [
  CURRENT_YEAR + 1,
  CURRENT_YEAR,
  CURRENT_YEAR - 1,
  CURRENT_YEAR - 2,
  CURRENT_YEAR - 3,
];

export default function RegisterPage() {
  const router = useRouter();

  const [nim, setNim] = useState("");
  const [fullName, setFullName] = useState("");
  const [facultyCode, setFacultyCode] = useState("");
  const [prodiCode, setProdiCode] = useState("");
  const [division, setDivision] = useState("");
  const [batchYear, setBatchYear] = useState<string>(String(CURRENT_YEAR));
  const [whatsapp, setWhatsapp] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedFaculty = useMemo(
    () => umpAcademicData.fakultas.find((f) => f.kode === facultyCode) ?? null,
    [facultyCode]
  );

  const availableProdi = useMemo(
    () => selectedFaculty?.program_studi ?? [],
    [selectedFaculty]
  );

  const selectedProdi = useMemo(
    () => availableProdi.find((p) => p.kode === prodiCode) ?? null,
    [availableProdi, prodiCode]
  );

  function handleFacultyChange(nextFacultyCode: string) {
    setFacultyCode(nextFacultyCode);
    setProdiCode("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const nimCheck = validateNim(nim);
    if (!nimCheck.valid) {
      setErrorMessage(nimCheck.error ?? "NIM tidak valid.");
      return;
    }

    const cleanedName = fullName.trim();
    if (cleanedName.length < 3) {
      setErrorMessage("Nama lengkap wajib diisi (minimal 3 karakter).");
      return;
    }

    if (!selectedFaculty || !selectedProdi) {
      setErrorMessage("Silakan pilih Fakultas dan Program Studi terlebih dahulu.");
      return;
    }

    if (!division) {
      setErrorMessage("Silakan pilih Divisi GenBI UMP.");
      return;
    }

    const waCheck = normalizeWhatsapp(whatsapp);
    if (!waCheck.valid) {
      setErrorMessage(waCheck.error ?? "Nomor WhatsApp tidak valid.");
      return;
    }

    const pinCheck = validatePinOrPassword(pin);
    if (!pinCheck.valid) {
      setErrorMessage(pinCheck.error ?? "PIN / Password tidak valid.");
      return;
    }

    if (pin !== confirmPin) {
      setErrorMessage("Konfirmasi PIN / Password tidak cocok.");
      return;
    }

    const parsedYear = Number.parseInt(batchYear, 10);
    if (Number.isNaN(parsedYear)) {
      setErrorMessage("Tahun angkatan GenBI tidak valid.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const internalEmail = nimToInternalEmail(nim);

      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: internalEmail,
        password: pin,
        options: {
          data: {
            nim: nim.trim(),
            full_name: cleanedName,
          },
        },
      });

      if (signUpError) {
        const lowerMsg = signUpError.message.toLowerCase();
        if (lowerMsg.includes("already registered")) {
          setErrorMessage(
            "NIM ini sudah terdaftar. Silakan masuk melalui halaman Login."
          );
        } else if (
          lowerMsg.includes("not authorized") ||
          lowerMsg.includes("rate limit")
        ) {
          setErrorMessage(
            "Pendaftaran gagal karena Supabase masih mencoba mengirim email verifikasi. Pastikan opsi 'Confirm email' dimatikan di Supabase Dashboard → Authentication → Providers → Email."
          );
        } else if (lowerMsg.includes("email") && lowerMsg.includes("invalid")) {
          setErrorMessage(
            "NIM tidak dapat diproses oleh autentikasi Supabase. Pastikan NIM hanya terdiri dari huruf atau angka tanpa spasi."
          );
        } else {
          setErrorMessage(`Gagal membuat akun: ${signUpError.message}`);
        }
        return;
      }

      const user = authData.user;
      if (!user) {
        setErrorMessage("Pendaftaran gagal diproses. Silakan coba lagi.");
        return;
      }

      if (user.identities && user.identities.length === 0) {
        setErrorMessage(
          "NIM ini sudah terdaftar sebelumnya. Silakan masuk melalui halaman Login."
        );
        return;
      }

      if (!authData.session) {
        setErrorMessage(
          "Akun Auth terbuat, namun sesi belum aktif karena konfirmasi email Supabase masih menyala. Nonaktifkan 'Confirm email' di Supabase Auth Settings."
        );
        return;
      }

      const { error: profileError } = await supabase.from("profiles").insert({
        id: user.id,
        nim: nim.trim(),
        full_name: cleanedName,
        faculty_code: selectedFaculty.kode,
        faculty_name: selectedFaculty.nama,
        prodi_code: selectedProdi.kode,
        prodi_name: selectedProdi.nama,
        degree: selectedProdi.jenjang,
        division,
        batch_year: parsedYear,
        whatsapp: waCheck.value,
        role: "member",
        status: "pending",
      });

      if (profileError) {
        if (profileError.code === "23505") {
          setErrorMessage("NIM sudah terdaftar pada profil anggota.");
        } else {
          setErrorMessage(
            `Akun dibuat, namun gagal menyimpan profil: ${profileError.message}`
          );
        }
        return;
      }

      setSuccessMessage(
        "Pendaftaran berhasil! Mengalihkan ke halaman status persetujuan..."
      );
      router.replace("/waiting-approval");
      router.refresh();
    } catch {
      setErrorMessage(
        "Terjadi kesalahan jaringan saat mendaftar. Periksa koneksi Anda dan coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-lg">
        <AuthBrandHeader
          title="Registrasi Anggota Baru"
          subtitle="Lengkapi data mahasiswa UMP untuk mengajukan aktivasi akun GenBI."
        />

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="nim"
                  className="block text-sm font-semibold text-slate-700"
                >
                  NIM UMP <span className="text-red-500">*</span>
                </label>
                <input
                  id="nim"
                  name="nim"
                  type="text"
                  inputMode="numeric"
                  autoComplete="username"
                  required
                  value={nim}
                  onChange={(e) => setNim(e.target.value)}
                  placeholder="Contoh: 2303040001"
                  className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
                />
              </div>

              <div>
                <label
                  htmlFor="batch_year"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Angkatan GenBI <span className="text-red-500">*</span>
                </label>
                <select
                  id="batch_year"
                  name="batch_year"
                  value={batchYear}
                  onChange={(e) => setBatchYear(e.target.value)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
                >
                  {BATCH_YEARS.map((year) => (
                    <option key={year} value={year}>
                      GenBI {year}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="full_name"
                className="block text-sm font-semibold text-slate-700"
              >
                Nama Lengkap <span className="text-red-500">*</span>
              </label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap sesuai KTM"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              />
            </div>

            <div>
              <label
                htmlFor="faculty"
                className="block text-sm font-semibold text-slate-700"
              >
                Fakultas <span className="text-red-500">*</span>
              </label>
              <select
                id="faculty"
                name="faculty"
                required
                value={facultyCode}
                onChange={(e) => handleFacultyChange(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              >
                <option value="">-- Pilih Fakultas --</option>
                {umpAcademicData.fakultas.map((f) => (
                  <option key={f.kode} value={f.kode}>
                    {f.nama} ({f.singkatan})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prodi"
                className="block text-sm font-semibold text-slate-700"
              >
                Program Studi (D3 / D4 / S1){" "}
                <span className="text-red-500">*</span>
              </label>
              <select
                id="prodi"
                name="prodi"
                required
                disabled={!selectedFaculty}
                value={prodiCode}
                onChange={(e) => setProdiCode(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              >
                <option value="">
                  {selectedFaculty
                    ? "-- Pilih Program Studi --"
                    : "-- Pilih Fakultas terlebih dahulu --"}
                </option>
                {availableProdi.map((prodi) => (
                  <option key={prodi.kode} value={prodi.kode}>
                    {prodi.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="division"
                className="block text-sm font-semibold text-slate-700"
              >
                Divisi GenBI UMP <span className="text-red-500">*</span>
              </label>
              <select
                id="division"
                name="division"
                required
                value={division}
                onChange={(e) => setDivision(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              >
                <option value="">-- Pilih Divisi GenBI UMP --</option>
                {umpAcademicData.divisi_genbi.map((div) => (
                  <option key={div.kode} value={div.nama}>
                    {div.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="whatsapp"
                className="block text-sm font-semibold text-slate-700"
              >
                Nomor WhatsApp Aktif <span className="text-red-500">*</span>
              </label>
              <input
                id="whatsapp"
                name="whatsapp"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pin"
                  className="block text-sm font-semibold text-slate-700"
                >
                  PIN / Password <span className="text-red-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="pin"
                    name="pin"
                    type={showPin ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Min. 6 karakter/digit"
                    className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                    className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center text-slate-500 hover:text-bi-navy"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm_pin"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Konfirmasi PIN <span className="text-red-500">*</span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="confirm_pin"
                    name="confirm_pin"
                    type={showConfirmPin ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="Ulangi PIN / Password"
                    className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPin((prev) => !prev)}
                    aria-label={
                      showConfirmPin
                        ? "Sembunyikan konfirmasi PIN"
                        : "Tampilkan konfirmasi PIN"
                    }
                    className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center text-slate-500 hover:text-bi-navy"
                  >
                    {showConfirmPin ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-genbi-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mendaftarkan Akun...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Daftar Sekarang
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Sudah punya akun aktif?{" "}
            <Link
              href="/login"
              className="font-semibold text-genbi-blue hover:text-bi-navy hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

