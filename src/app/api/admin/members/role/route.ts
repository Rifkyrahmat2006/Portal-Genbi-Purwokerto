import { NextResponse } from "next/server";
import { withActor } from "@/server/route";
import { setMemberRole } from "@/server/services/auth";

export async function PATCH(request: Request) {
  return withActor(request, async (actor) => {
    const body = await request.json().catch(() => null);
    return NextResponse.json({ member: await setMemberRole(actor, body) });
  });
}
