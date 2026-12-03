import type { EventCategory } from "@/types/database";

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  rapat: "Rapat",
  proker: "Program Kerja",
  kegiatan_bi: "Kegiatan BI",
  nasional: "Nasional",
  lainnya: "Lainnya",
};

export const EVENT_CATEGORIES: EventCategory[] = [
  "rapat",
  "proker",
  "kegiatan_bi",
  "nasional",
  "lainnya",
];

/**
 * Mengonversi ISO timestamp menjadi format `YYYY-MM-DDTHH:mm` pada zona waktu WIB (Asia/Jakarta).
 */
export function toJakartaDatetimeLocal(isoString: string | null | undefined): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");

  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/**
 * Mengonversi nilai input `datetime-local` (dianggap WIB +07:00) ke ISO UTC string.
 */
export function fromJakartaDatetimeLocal(localValue: string): string {
  if (!localValue) return "";
  const normalized = localValue.length === 16 ? `${localValue}:00` : localValue;
  return new Date(`${normalized}+07:00`).toISOString();
}

export function formatWibDateRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateFmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const timeFmt = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  const startDate = dateFmt.format(start);
  const endDate = dateFmt.format(end);

  if (startDate === endDate) {
    return `${startDate}, ${timeFmt.format(start)} – ${timeFmt.format(end)} WIB`;
  }
  return `${startDate} ${timeFmt.format(start)} – ${endDate} ${timeFmt.format(end)} WIB`;
}

export function formatWibDateTime(isoString: string | null | undefined): string {
  if (!isoString) return "-";
  return `${new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(isoString))} WIB`;
}

/**
 * Mengembalikan tanggal kalender `YYYY-MM-DD` pada zona waktu WIB (Asia/Jakarta).
 */
export function getWibDateKey(dateInput: Date | string | number): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatWibDateLabel(isoString: string | null | undefined): string {
  if (!isoString) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(isoString));
}

export function getEventHariHStatus(
  startIso: string,
  endIso: string,
  nowInput: Date | string | number
): "before" | "today" | "after" {
  const todayKey = getWibDateKey(nowInput);
  const startKey = getWibDateKey(startIso);
  const endKey = getWibDateKey(endIso);

  if (!todayKey || !startKey || !endKey) return "before";
  if (todayKey < startKey) return "before";
  if (todayKey > endKey) return "after";
  return "today";
}

