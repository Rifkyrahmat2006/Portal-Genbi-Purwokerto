import type { CampusAccess } from "@/lib/campus-access";
import { CAMPUS_IDS, getCampus } from "@/lib/campuses";
import { isPusat, type Actor } from "./guard";
import { adminScope } from "./scope";
import { getDivisionNames } from "./services/campus";

export async function getCampusAccess(actor: Actor, requested?: string | string[]): Promise<CampusAccess> {
  const entries = await Promise.all(
    ["", ...CAMPUS_IDS].map(async (id) => [id, await getDivisionNames(id || null)] as const)
  );
  return {
    isPusat: isPusat(actor),
    ownCampusId: getCampus(actor.campus_id)?.id ?? null,
    scope: adminScope(actor, requested) ?? null,
    divisionsByCampus: Object.fromEntries(entries),
  };
}
