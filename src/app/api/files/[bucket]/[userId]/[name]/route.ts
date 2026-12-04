import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { canAdminCampus, isAdmin, type Actor } from "@/server/guard";
import { jsonError, withActor } from "@/server/route";
import { isBucket, readStoredFile } from "@/server/storage";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

/** Admin hanya boleh membuka bukti milik anggota kampusnya. */
async function adminOfOwner(actor: Actor, userId: string) {
  if (!isAdmin(actor)) return false;
  const [owner] = await db().select({ campus_id: profiles.campus_id }).from(profiles).where(eq(profiles.id, userId)).limit(1);
  return Boolean(owner) && canAdminCampus(actor, owner.campus_id);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ bucket: string; userId: string; name: string }> }
) {
  return withActor(request, async (actor) => {
    const { bucket, userId, name } = await params;
    if (!isBucket(bucket)) return jsonError("File tidak ditemukan.", 404);

    // Avatar tampil di leaderboard; bukti lain hanya untuk pemilik dan admin
    const allowed =
      actor.id === userId ||
      (bucket === "avatars" ? actor.status === "active" : await adminOfOwner(actor, userId));
    const type = CONTENT_TYPES[name.split(".").pop() ?? ""];
    const data = allowed && type ? await readStoredFile(bucket, `${userId}/${name}`) : null;
    if (!data) return jsonError("File tidak ditemukan.", 404);

    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": type,
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
