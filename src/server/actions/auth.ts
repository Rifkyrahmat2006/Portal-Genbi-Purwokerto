"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { clientIp, runAction, runPublic } from "../request";
import * as auth from "../services/auth";
import * as google from "../services/google";
import { endSession, getSessionToken, startSession } from "../session";

export async function login(input: unknown) {
  return runPublic(async () => {
    const { userId, status } = await auth.authenticate(input, await clientIp());
    await startSession(userId);
    return { status };
  });
}

export async function register(input: unknown) {
  return runPublic(async () => {
    const userId = await auth.registerMember(input, await clientIp());
    await startSession(userId);
    return null;
  });
}

export async function logout() {
  await endSession();
}

export async function getMyProfileSummary() {
  return runAction(async (actor) => {
    const [row] = await db()
      .select({
        nim: profiles.nim,
        full_name: profiles.full_name,
        faculty_name: profiles.faculty_name,
        prodi_name: profiles.prodi_name,
        degree: profiles.degree,
        division: profiles.division,
        batch_year: profiles.batch_year,
        status: profiles.status,
      })
      .from(profiles)
      .where(eq(profiles.id, actor.id))
      .limit(1);
    return row ?? null;
  });
}

export async function changePin(input: unknown) {
  return runAction(async (actor) => {
    await auth.changeOwnPin(actor, input, await getSessionToken());
    return null;
  });
}

export async function setMemberStatus(memberId: unknown, status: unknown) {
  return runAction((actor) => auth.setMemberStatus(actor, memberId, status));
}

export async function setCampusEmail(memberId: unknown, email: unknown) {
  return runAction((actor) => auth.setCampusEmail(actor, memberId, email));
}

export async function grantPusat(input: unknown) {
  return runAction((actor) => auth.grantPusat(actor, input));
}

export async function revokePusat(input: unknown) {
  return runAction((actor) => auth.revokePusat(actor, input));
}

export async function changeOwnEmail(input: unknown) {
  return runAction((actor) => auth.changeOwnEmail(actor, input));
}

export async function unlinkGoogle() {
  return runAction(async (actor) => {
    await google.unlinkGoogle(actor);
    return null;
  });
}
