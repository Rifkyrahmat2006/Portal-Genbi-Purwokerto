"use server";

import { runAction } from "../request";
import * as admin from "../services/admin";
import * as attendance from "../services/attendance";

export async function verifyRecord(input: unknown) {
  return runAction((actor) => admin.verifyRecord(actor, input));
}

export async function saveEvent(eventId: unknown, input: unknown) {
  return runAction((actor) => admin.saveEvent(actor, eventId, input));
}

export async function deleteEvent(eventId: unknown) {
  return runAction((actor) => admin.deleteEvent(actor, eventId));
}

export async function getEventAttendanceData(eventId: unknown) {
  return runAction((actor) => admin.getEventAttendanceData(actor, eventId));
}

export async function markPresent(input: unknown) {
  return runAction((actor) => attendance.markPresent(actor, input));
}

export async function saveAnnouncement(announcementId: unknown, input: unknown) {
  return runAction((actor) => admin.saveAnnouncement(actor, announcementId, input));
}

export async function setAnnouncementPinned(announcementId: unknown, pinned: unknown) {
  return runAction((actor) => admin.setAnnouncementPinned(actor, announcementId, pinned));
}

export async function deleteAnnouncement(announcementId: unknown) {
  return runAction((actor) => admin.deleteAnnouncement(actor, announcementId));
}

export async function createPoll(input: unknown) {
  return runAction((actor) => admin.createPoll(actor, input));
}

export async function setPollActive(pollId: unknown, active: unknown) {
  return runAction((actor) => admin.setPollActive(actor, pollId, active));
}

export async function deletePoll(pollId: unknown) {
  return runAction((actor) => admin.deletePoll(actor, pollId));
}

export async function saveScoringConfig(configId: unknown, input: unknown) {
  return runAction((actor) => admin.saveScoringConfig(actor, configId, input));
}

export async function saveMedsosTarget(targetId: unknown, input: unknown) {
  return runAction((actor) => admin.saveMedsosTarget(actor, targetId, input));
}

export async function setMedsosTargetActive(targetId: unknown, active: unknown) {
  return runAction((actor) => admin.setMedsosTargetActive(actor, targetId, active));
}

export async function deleteMedsosTarget(targetId: unknown) {
  return runAction((actor) => admin.deleteMedsosTarget(actor, targetId));
}
