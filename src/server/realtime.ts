import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import Pusher from "pusher";

/**
 * Instant updates (optional). When PUSHER_* env vars are set, every request that bumped
 * `settings.live_version` broadcasts the new version on channel "indy" after it committed.
 * Screens that hear it re-fetch through the normal, authenticated RPCs — the broadcast carries no data.
 * Without the env vars nothing is sent and screens fall back to polling.
 */
const pusher =
  process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET && process.env.PUSHER_CLUSTER
    ? new Pusher({
        appId: process.env.PUSHER_APP_ID,
        key: process.env.PUSHER_KEY,
        secret: process.env.PUSHER_SECRET,
        cluster: process.env.PUSHER_CLUSTER,
        useTLS: true,
      })
    : null;

export const CHANNEL = "indy";
export const EVENT = "changed";

const store = new AsyncLocalStorage<{ changed: boolean }>();

/** Runs a request; returns whether anything inside called markChanged(). */
export async function trackChanges<T>(fn: () => Promise<T>): Promise<{ result: T; changed: boolean }> {
  const state = { changed: false };
  const result = await store.run(state, fn);
  return { result, changed: state.changed };
}

export function markChanged() {
  const s = store.getStore();
  if (s) s.changed = true;
}

export async function announce(version: number) {
  if (!pusher) return;
  try {
    await pusher.trigger(CHANNEL, EVENT, { v: version });
  } catch (err) {
    console.error("[realtime] pusher trigger failed", err);
  }
}
