import type { Actor } from "../guard";
import { adminIds, notify } from "./notifications";
import { getWibTodayDate } from "@/lib/portal-helpers";

/** Memberi tahu admin ada pengajuan baru; paling banyak sekali sehari per admin per kampus. */
export async function notifyValidationQueue(actor: Actor) {
  await notify(await adminIds(actor.campus_id, actor.id), {
    title: "Ada antrean validasi baru",
    body: "Anggota mengirim pengajuan yang menunggu pemeriksaan.",
    url: "/admin/validasi",
    key: `antrean:${actor.campus_id ?? "pusat"}:${getWibTodayDate()}`,
  });
}
