"use server";

import { runAction } from "../request";
import * as notifications from "../services/notifications";

export async function countUnread() {
  return runAction((actor) => notifications.countUnread(actor));
}

export async function markRead(notificationId?: unknown) {
  return runAction(async (actor) => {
    await notifications.markRead(actor, notificationId);
    return null;
  });
}

export async function getPushPublicKey() {
  return runAction(async () => (await notifications.getVapidKeys()).publicKey);
}

export async function savePushSubscription(subscription: unknown) {
  return runAction(async (actor) => {
    await notifications.savePushSubscription(actor, subscription);
    return null;
  });
}

export async function removePushSubscription(endpoint: unknown) {
  return runAction(async (actor) => {
    await notifications.removePushSubscription(actor, endpoint);
    return null;
  });
}
