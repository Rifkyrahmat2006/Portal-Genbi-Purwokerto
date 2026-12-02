import umpData from "@/data/ump-fakultas-prodi.json";

export interface ProdiItem {
  kode: string;
  nama: string;
  jenjang: string;
  label: string;
}

export interface FakultasItem {
  kode: string;
  nama: string;
  singkatan: string;
  program_studi: ProdiItem[];
}

export interface DivisiItem {
  kode: string;
  nama: string;
}

export interface UmpAcademicData {
  metadata: {
    universitas: string;
    singkatan: string;
    komisariat: string;
    kpwbi: string;
    cakupan_jenjang: string[];
    total_fakultas: number;
    total_prodi: number;
  };
  divisi_genbi: DivisiItem[];
  fakultas: FakultasItem[];
}

export const umpAcademicData = umpData as UmpAcademicData;

export const INTERNAL_EMAIL_DOMAIN = "genbiump.com";

/**
 * Mengonversi NIM mahasiswa menjadi email internal deterministik untuk Supabase Auth.
 */
export function nimToInternalEmail(nim: string): string {
  return `${nim.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}

/**
 * Memvalidasi format NIM mahasiswa UMP.
 */
export function validateNim(nim: string): { valid: boolean; error?: string } {
  const cleaned = nim.trim();
  if (!cleaned) {
    return { valid: false, error: "NIM wajib diisi." };
  }
  if (!/^[A-Za-z0-9]{5,20}$/.test(cleaned)) {
    return {
      valid: false,
      error: "NIM harus terdiri dari 5–20 karakter huruf/angka tanpa spasi.",
    };
  }
  return { valid: true };
}

/**
 * Memvalidasi PIN atau password minimal 6 karakter/digit.
 */
export function validatePinOrPassword(pin: string): {
  valid: boolean;
  error?: string;
} {
  if (!pin || pin.length < 6) {
    return {
      valid: false,
      error: "PIN / Password minimal 6 karakter atau digit.",
    };
  }
  return { valid: true };
}

/**
 * Memvalidasi dan menormalkan nomor WhatsApp Indonesia.
 */
export function normalizeWhatsapp(phone: string): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const digits = phone.replace(/[^\d+]/g, "").trim();
  if (!digits) {
    return { valid: false, value: "", error: "Nomor WhatsApp wajib diisi." };
  }
  if (!/^(\+?62|0)8[1-9][0-9]{7,11}$/.test(digits)) {
    return {
      valid: false,
      value: digits,
      error: "Masukkan nomor WhatsApp aktif yang valid (contoh: 081234567890).",
    };
  }
  return { valid: true, value: digits };
}

