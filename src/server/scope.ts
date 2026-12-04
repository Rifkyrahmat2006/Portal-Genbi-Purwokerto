import { eq, isNull, or, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { getCampus, type CampusId } from "@/lib/campuses";
import { isPusat, type Actor } from "./guard";

/** Syarat SQL: baris yang boleh dilihat pengguna (kampusnya + gabungan). */
export function visibleTo(column: MySqlColumn, actor: Actor): SQL | undefined {
  if (isPusat(actor)) return undefined;
  return actor.campus_id ? or(isNull(column), eq(column, actor.campus_id)) : isNull(column);
}

/**
 * Kampus yang sedang dikelola di halaman admin. Pusat boleh memilih lewat `requested`
 * (undefined = semua); selain pusat selalu kampusnya sendiri.
 */
export function adminScope(actor: Actor, requested?: string | string[]): CampusId | undefined {
  if (isPusat(actor)) return getCampus(typeof requested === "string" ? requested : null)?.id;
  return getCampus(actor.campus_id)?.id;
}

/** Syarat SQL untuk data milik kampus pada cakupan admin. Tanpa kewenangan berarti tidak ada baris. */
export function ownedBy(column: MySqlColumn, actor: Actor, scope: CampusId | undefined): SQL | undefined {
  if (scope) return eq(column, scope);
  return isPusat(actor) ? undefined : sql`1 = 0`;
}

/** Seperti ownedBy, tetapi data gabungan ikut ditampilkan. */
export function ownedOrJoint(column: MySqlColumn, actor: Actor, scope: CampusId | undefined): SQL | undefined {
  if (scope) return or(isNull(column), eq(column, scope));
  return isPusat(actor) ? undefined : isNull(column);
}
