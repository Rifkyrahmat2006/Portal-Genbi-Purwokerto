import type { CampusId } from "@/lib/campuses";

/** Konteks kampus yang dikirim server ke komponen admin. Hak akses tetap diperiksa server. */
export interface CampusAccess {
  isPusat: boolean;
  userId: string;
  /** Ketua dan pusat boleh mencatat presensi manual. */
  canMarkAttendance: boolean;
  /** Kampus akun sendiri; null untuk akun pusat. */
  ownCampusId: CampusId | null;
  /** Kampus yang sedang dilihat; null berarti semua. */
  scope: CampusId | null;
  /** Nama divisi per kampus; kunci "" berisi gabungan semua kampus. */
  divisionsByCampus: Record<string, string[]>;
}

export const canManage = (access: CampusAccess, campusId: string | null) =>
  access.isPusat || campusId === access.ownCampusId;
