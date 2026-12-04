import type { AccountStatus, UserRole } from "@/types/database";
import { SafeAppError } from "@/lib/security-helpers";

/** Pengguna yang sedang menjalankan sebuah aksi. Selalu berasal dari sesi, bukan dari input. */
export interface Actor {
  id: string;
  nim: string;
  full_name: string;
  division: string;
  campus_id: string | null;
  role: UserRole;
  status: AccountStatus;
}

/** Ditolak karena peran atau status akun (HTTP 403). */
export class ForbiddenError extends SafeAppError {}

export const isAdmin = (actor: Actor) =>
  actor.status === "active" && (actor.role === "admin" || actor.role === "super_admin");

export const isSuperAdmin = (actor: Actor) => actor.status === "active" && actor.role === "super_admin";

export function assertActive(actor: Actor) {
  if (actor.status !== "active") {
    throw new ForbiddenError("Hanya anggota berstatus aktif yang diizinkan melakukan tindakan ini.");
  }
}

export function assertAdmin(actor: Actor) {
  if (!isAdmin(actor)) {
    throw new ForbiddenError("Anda tidak memiliki izin untuk melakukan tindakan ini.");
  }
}

export function assertSuperAdmin(actor: Actor) {
  if (!isSuperAdmin(actor)) {
    throw new ForbiddenError("Hanya Super Admin aktif yang diizinkan melakukan tindakan ini.");
  }
}

// ---------------------------------------------------------------- Kampus
// Pusat = Super Admin tanpa kampus. Ketua komisariat = Super Admin dengan kampus.

export const isPusat = (actor: Actor) => isSuperAdmin(actor) && actor.campus_id === null;

/** `campusId` null berarti data gabungan, yang hanya boleh dikelola pusat. */
export const canAdminCampus = (actor: Actor, campusId: string | null) =>
  isPusat(actor) || (isAdmin(actor) && campusId !== null && actor.campus_id === campusId);

export function assertCampusAdmin(actor: Actor, campusId: string | null) {
  if (!canAdminCampus(actor, campusId)) {
    throw new ForbiddenError("Data ini berada di luar kewenangan kampus Anda.");
  }
}

export function assertCampusSuperAdmin(actor: Actor, campusId: string | null) {
  assertSuperAdmin(actor);
  assertCampusAdmin(actor, campusId);
}

export function assertPusat(actor: Actor) {
  if (!isPusat(actor)) throw new ForbiddenError("Hanya Super Admin pusat yang diizinkan melakukan tindakan ini.");
}

/** Anggota melihat data kampusnya dan data gabungan; pusat melihat semuanya. */
export const canSeeCampus = (actor: Actor, campusId: string | null) =>
  isPusat(actor) || campusId === null || actor.campus_id === campusId;
