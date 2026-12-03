import type {
  AccountStatus,
  AchievementLevel,
  BusynessType,
  MedsosPlatform,
  UserRole,
  VerificationStatus,
} from "@/types/database";

export const MEDSOS_PLATFORMS: MedsosPlatform[] = [
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
  "x",
  "lainnya",
];

export const MEDSOS_PLATFORM_LABELS: Record<string, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  x: "X (Twitter)",
  lainnya: "Lainnya",
};

export const ACHIEVEMENT_LEVELS: AchievementLevel[] = [
  "universitas",
  "kabupaten",
  "provinsi",
  "nasional",
  "internasional",
];

export const ACHIEVEMENT_LEVEL_LABELS: Record<AchievementLevel, string> = {
  universitas: "Universitas / Kampus",
  kabupaten: "Kabupaten / Kota",
  provinsi: "Provinsi / Regional",
  nasional: "Nasional",
  internasional: "Internasional",
};

export const BUSYNESS_TYPES: BusynessType[] = [
  "magang",
  "kkn",
  "kerja",
  "organisasi",
  "pertukaran_pelajar",
  "lainnya",
];

export const BUSYNESS_TYPE_LABELS: Record<BusynessType, string> = {
  magang: "Magang / Studi Independen",
  kkn: "KKN / Pengabdian Masyarakat",
  kerja: "Bekerja / Freelance",
  organisasi: "Organisasi / Kepanitiaan Luar",
  pertukaran_pelajar: "Pertukaran Pelajar / IISMA",
  lainnya: "Kesibukan Lainnya",
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  pending: "Menunggu Verifikasi",
  approved: "Disetujui",
  rejected: "Ditolak",
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  pending: "Menunggu Persetujuan",
  active: "Aktif",
  inactive: "Nonaktif / Alumni",
  rejected: "Ditolak",
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  member: "Anggota",
  admin: "Admin / Pengurus",
  super_admin: "Super Admin",
};

export function getWibPeriodMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function getWibTodayDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatPeriodMonthLabel(periodMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(periodMonth)) return periodMonth;
  const [yearStr, monthStr] = periodMonth.split("-");
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 15));
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatWibDateOnly(dateString: string | null | undefined): string {
  if (!dateString) return "-";
  const date =
    dateString.length === 10
      ? new Date(`${dateString}T00:00:00+07:00`)
      : new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export interface ScorePredicateInfo {
  grade: "A" | "B" | "C" | "D";
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export interface ScorePredicateRange {
  grade: "A" | "B" | "C" | "D";
  label: string;
  shortLabel: string;
  rangeLabel: string;
  badgeClass: string;
}

export const SCORE_PREDICATE_RANGES: ScorePredicateRange[] = [
  {
    grade: "D",
    label: "Perlu Evaluasi (D)",
    shortLabel: "Perlu Evaluasi",
    rangeLabel: "0.00 – 54.99",
    badgeClass: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  },
  {
    grade: "C",
    label: "Cukup Aktif (C)",
    shortLabel: "Cukup Aktif",
    rangeLabel: "55.00 – 69.99",
    badgeClass: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  },
  {
    grade: "B",
    label: "Aktif (B)",
    shortLabel: "Aktif",
    rangeLabel: "70.00 – 84.99",
    badgeClass: "bg-blue-50 text-genbi-blue ring-1 ring-blue-200",
  },
  {
    grade: "A",
    label: "Sangat Aktif (A)",
    shortLabel: "Sangat Aktif",
    rangeLabel: "85.00 – 100.00",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  },
];

export function getScorePredicate(totalScore: number): ScorePredicateInfo {
  const index =
    totalScore >= 85 ? 3 : totalScore >= 70 ? 2 : totalScore >= 55 ? 1 : 0;
  const item = SCORE_PREDICATE_RANGES[index];
  return {
    grade: item.grade,
    label: item.label,
    shortLabel: item.shortLabel,
    badgeClass: item.badgeClass,
  };
}

