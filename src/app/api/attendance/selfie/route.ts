import { NextResponse } from "next/server";
import { withActor } from "@/server/route";
import { submitSelfie } from "@/server/services/attendance";

export async function POST(request: Request) {
  return withActor(request, async (actor) => {
    const body = await request.json().catch(() => null);
    return NextResponse.json(await submitSelfie(actor, body));
  });
}
