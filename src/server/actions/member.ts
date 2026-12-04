"use server";

import { assertActive } from "../guard";
import { runAction } from "../request";
import * as member from "../services/member";
import { getMemberScores } from "../services/scores";

export async function getMyScore() {
  return runAction(async (actor) => {
    assertActive(actor);
    return (await getMemberScores(actor.campus_id)).find((score) => score.user_id === actor.id) ?? null;
  });
}

export async function updateContact(input: unknown) {
  return runAction((actor) => member.updateContact(actor, input));
}

export async function setAvatar(storedPath: unknown) {
  return runAction((actor) => member.setAvatar(actor, storedPath));
}

export async function saveMedsosReport(input: unknown) {
  return runAction((actor) => member.saveMedsosReport(actor, input));
}

export async function saveAchievement(input: unknown) {
  return runAction((actor) => member.saveAchievement(actor, input));
}

export async function saveBusyness(input: unknown) {
  return runAction((actor) => member.saveBusyness(actor, input));
}

export async function listPollVotes(pollIds: unknown) {
  return runAction((actor) => member.listPollVotes(actor, pollIds));
}

export async function castVote(pollId: unknown, optionId: unknown) {
  return runAction((actor) => member.castVote(actor, pollId, optionId));
}
