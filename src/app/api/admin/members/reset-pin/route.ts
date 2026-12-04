import { NextResponse } from "next/server";
import { withActor } from "@/server/route";
import { resetMemberPin } from "@/server/services/auth";

export async function POST(request: Request) {
  return withActor(request, async (actor) => {
    const body = await request.json().catch(() => null);
    const member = await resetMemberPin(actor, body);
    return NextResponse.json({
      success: true,
      message: `PIN / Password login untuk ${member.full_name} (${member.nim}) berhasil direset.`,
    });
  });
}
