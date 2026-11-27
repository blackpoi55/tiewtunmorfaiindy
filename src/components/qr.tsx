"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "./ui";

export function QrImage({ value, className, dark = "#15120f", light = "#f2eadb" }: { value: string; className?: string; dark?: string; light?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark, light } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [value, dark, light]);
  return (
    <div
      className={cn("aspect-square overflow-hidden rounded-2xl [&>svg]:h-full [&>svg]:w-full", className)}
      style={{ background: light }}
      // QR markup is generated locally by the qrcode library from our own URL
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}

export function tableUrl(token: string) {
  return `${window.location.origin}/t/${token}`;
}
