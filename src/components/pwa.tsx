"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { rpc } from "@/lib/rpc-client";

/* ---------------- service worker ---------------- */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/* ---------------- platform ---------------- */
export type Platform = "ios" | "android" | "mac" | "windows" | "other";

function detect(): Platform {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS reports as Mac
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  if (/Windows/.test(ua)) return "windows";
  return "other";
}

const noop = () => () => {};
export function usePlatform(): Platform | null {
  return useSyncExternalStore(noop, detect, () => null);
}

export function useStandalone(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(display-mode: standalone)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true,
    () => false,
  );
}

/* ---------------- install prompt (Chrome / Edge / Android) ---------------- */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIPEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

export function useInstallPrompt() {
  const available = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => deferred !== null,
    () => false,
  );
  const install = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    listeners.forEach((l) => l());
    return outcome === "accepted";
  }, []);
  return { available, install };
}

/* ---------------- web push ---------------- */
function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type PushState =
  | { kind: "loading" }
  | { kind: "unsupported" }
  | { kind: "needs-install" }
  | { kind: "not-configured" }
  | { kind: "denied" }
  | { kind: "off" }
  | { kind: "on"; endpoint: string; notifyOrders: boolean; notifyAlerts: boolean };

export function usePush(platform: Platform | null, standalone: boolean) {
  const [state, setState] = useState<PushState>({ kind: "loading" });
  const [role, setRole] = useState<"admin" | "kitchen" | null>(null);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(platform === "ios" && !standalone ? { kind: "needs-install" } : { kind: "unsupported" });
      return;
    }
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const sub = await reg.pushManager.getSubscription();
    const status = await rpc("push.status", { endpoint: sub?.endpoint });
    setRole(status.role);
    if (!status.configured || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return setState({ kind: "not-configured" });
    if (Notification.permission === "denied") return setState({ kind: "denied" });
    if (sub && status.subscribed) return setState({ kind: "on", endpoint: sub.endpoint, notifyOrders: status.notifyOrders, notifyAlerts: status.notifyAlerts });
    setState({ kind: "off" });
  }, [platform, standalone]);

  useEffect(() => {
    if (platform === null) return;
    // run on the next tick: the browser checks below are async anyway
    const t = setTimeout(() => void refresh().catch(() => setState({ kind: "unsupported" })), 0);
    return () => clearTimeout(t);
  }, [platform, refresh]);

  /** Must be called from a tap (iOS/Safari only allow the permission prompt from a user gesture). */
  const enable = useCallback(async () => {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      setState(perm === "denied" ? { kind: "denied" } : { kind: "off" });
      return false;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) }));
    const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    await rpc("push.subscribe", { endpoint: json.endpoint, keys: json.keys });
    await refresh();
    return true;
  }, [refresh]);

  const disable = useCallback(async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await rpc("push.unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
    await refresh();
  }, [refresh]);

  const setPrefs = useCallback(
    async (p: { notifyOrders: boolean; notifyAlerts: boolean }) => {
      if (state.kind !== "on") return;
      setState({ ...state, ...p });
      await rpc("push.update", { endpoint: state.endpoint, ...p });
    },
    [state],
  );

  const test = useCallback(async () => {
    if (state.kind !== "on") return;
    await rpc("push.test", { endpoint: state.endpoint });
  }, [state]);

  return { state, role, enable, disable, setPrefs, test };
}
