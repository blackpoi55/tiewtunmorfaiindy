"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { Registry } from "@/server/registry";

/** What a value looks like after a JSON round-trip (Dates become strings). */
export type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

export type RpcName = keyof Registry;
export type RpcIn<K extends RpcName> = z.input<Registry[K]["input"]>;
export type RpcOut<K extends RpcName> = Jsonify<Awaited<ReturnType<Registry[K]["handler"]>>>;

export class RpcError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function rpc<K extends RpcName>(name: K, input?: RpcIn<K>): Promise<RpcOut<K>> {
  let res: Response;
  try {
    res = await fetch(`/api/rpc/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: input === undefined ? "" : JSON.stringify(input),
      cache: "no-store",
    });
  } catch {
    throw new RpcError("เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ต", 0);
  }
  const json = (await res.json().catch(() => null)) as { ok: boolean; data?: unknown; error?: string } | null;
  if (!json || !json.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !String(name).startsWith("customer.") && name !== "auth.login") {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new RpcError(json?.error ?? "ระบบขัดข้อง", res.status);
  }
  return json.data as RpcOut<K>;
}

/**
 * Loads `name` and keeps it fresh: every `pollSec` it asks the cheap `live.version`
 * and only re-fetches the full data when something changed. Pauses while the tab is hidden.
 */
export function useLive<K extends RpcName>(
  name: K,
  input: RpcIn<K> | undefined,
  opts: {
    pollSec?: number;
    enabled?: boolean;
    /** used for the very first request only */
    firstInput?: RpcIn<K>;
    /** called with every fresh result (outside render) */
    onData?: (d: RpcOut<K>) => void;
    /** listen for instant "changed" pushes (Pusher) when configured; polling stays as a slow fallback */
    push?: boolean;
  } = {},
) {
  const [data, setData] = useState<RpcOut<K> | null>(null);
  const [error, setError] = useState<RpcError | null>(null);
  const versionRef = useRef<number | null>(null);
  const inputKey = JSON.stringify(input ?? null);
  const inputRef = useRef(input);
  const firstRef = useRef(opts.firstInput);
  const onDataRef = useRef(opts.onData);
  useEffect(() => {
    inputRef.current = input;
    onDataRef.current = opts.onData;
  });
  const enabled = opts.enabled ?? true;
  const [pollSec, setPollSec] = useState(opts.pollSec ?? 5);
  const pushOn = useLivePush(enabled && (opts.push ?? false), versionRef);
  const effectivePoll = pushOn ? Math.max(pollSec, 30) : pollSec;

  const load = useCallback(async () => {
    try {
      const inp = firstRef.current ?? inputRef.current;
      firstRef.current = undefined;
      const d = await rpc(name, inp);
      const rec = d as unknown as { version?: number; pollSec?: number };
      if (typeof rec?.version === "number") versionRef.current = rec.version;
      if (typeof rec?.pollSec === "number" && !opts.pollSec) setPollSec(rec.pollSec);
      onDataRef.current?.(d);
      setData(d);
      setError(null);
      return d;
    } catch (e) {
      setError(e as RpcError);
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, inputKey]);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [load, enabled]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const tick = async () => {
      if (stopped) return;
      if (typeof document !== "undefined" && document.hidden) return schedule();
      try {
        const { v } = await rpc("live.version");
        failures = 0;
        if (versionRef.current === null || v !== versionRef.current) {
          versionRef.current = v;
          await load();
        }
      } catch {
        failures++;
      }
      schedule();
    };
    const schedule = () => {
      if (stopped) return;
      const backoff = Math.min(60, effectivePoll * Math.pow(2, Math.min(failures, 3)));
      timer = setTimeout(tick, backoff * 1000);
    };
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void tick();
      }
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, effectivePoll, enabled]);

  // a push arrived with a newer version -> refetch now
  useEffect(() => {
    if (!pushOn) return;
    const onPush = () => void load();
    window.addEventListener("indy:changed", onPush);
    return () => window.removeEventListener("indy:changed", onPush);
  }, [pushOn, load]);

  return { data, error, reload: load, setData };
}

/* ---------------- Pusher (one shared connection per tab) ---------------- */
type PushState = { client: { disconnect(): void } | null; users: number; last: number; ready: Promise<boolean> | null };
const push: PushState = { client: null, users: 0, last: -1, ready: null };

function connectPush(): Promise<boolean> {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return Promise.resolve(false);
  push.ready ??= import("pusher-js")
    .then(({ default: Pusher }) => {
      const client = new Pusher(key, { cluster });
      client.subscribe("indy").bind("changed", (msg: { v: number }) => {
        if (msg?.v === push.last) return;
        push.last = msg?.v ?? -1;
        window.dispatchEvent(new Event("indy:changed"));
      });
      push.client = client;
      return true;
    })
    .catch(() => false);
  return push.ready;
}

function useLivePush(want: boolean, versionRef: React.RefObject<number | null>) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!want) return;
    let alive = true;
    push.users++;
    void connectPush().then((ok) => alive && setOn(ok));
    const onChanged = () => {
      versionRef.current = null; // force the next version check to refetch too
    };
    window.addEventListener("indy:changed", onChanged);
    return () => {
      alive = false;
      window.removeEventListener("indy:changed", onChanged);
      if (--push.users === 0 && push.client) {
        push.client.disconnect();
        push.client = null;
        push.ready = null;
      }
    };
  }, [want, versionRef]);
  return want && on;
}
