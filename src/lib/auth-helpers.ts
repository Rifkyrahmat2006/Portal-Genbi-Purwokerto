/**
 * Memvalidasi format NIM mahasiswa.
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

