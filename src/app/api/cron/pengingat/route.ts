import { connection, NextResponse } from "next/server";
import { SafeAppError } from "@/lib/security-helpers";
import { consumeRateLimit } from "@/server/rate-limit";
import { runReminders } from "@/server/services/reminders";

/**
 * Dipanggil cron hosting. Sengaja tanpa rahasia: setiap pengingat hanya terkirim sekali,
 * jadi panggilan tambahan tidak berbuat apa-apa, dan lajunya dibatasi.
 */
export async function GET() {
  await connection();
  try {
    await consumeRateLimit("cron:pengingat", 30, 10 * 60);
    return NextResponse.json({ terkirim: await runReminders() });
  } catch (error) {
    if (error instanceof SafeAppError) return NextResponse.json({ error: error.message }, { status: 429 });
    console.error(error);
    return NextResponse.json({ error: "Pengingat gagal dijalankan." }, { status: 500 });
  }
}
