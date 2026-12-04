import { isAdmin } from "@/server/guard";
import { jsonError, withActor } from "@/server/route";
import { isBucket, readStoredFile } from "@/server/storage";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ bucket: string; userId: string; name: string }> }
) {
  return withActor(request, async (actor) => {
    const { bucket, userId, name } = await params;
    if (!isBucket(bucket)) return jsonError("File tidak ditemukan.", 404);

    // Avatar tampil di leaderboard; bukti lain hanya untuk pemilik dan admin
    const allowed =
      bucket === "avatars" ? actor.status === "active" || actor.id === userId : actor.id === userId || isAdmin(actor);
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
