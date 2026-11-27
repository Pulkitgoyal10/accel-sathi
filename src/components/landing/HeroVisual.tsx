"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { deviceFallback, type FallbackReason } from "@/lib/three/capability";

/** After the page has loaded, the 3D code waits for a sign of the visitor, or this long. */
const IDLE_START_MS = 6000;
const SIGNS = ["pointermove", "pointerdown", "touchstart", "scroll", "keydown"] as const;

type State = FallbackReason | "waiting" | "live" | "failed";

/**
 * A still picture of the scene, with the live 3D scene laid over it on devices that can take it.
 * Reduced motion, Save-Data, little memory, no WebGL or any failure (a blocked script included)
 * all leave the picture.
 */
export function HeroVisual() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<State>("waiting");

  useEffect(() => {
    let handle: { dispose(): void } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    let started = false;
    const start = async () => {
      if (started) return;
      started = true;
      stopWaiting();
      const reason = deviceFallback();
      if (reason) return setState(reason);
      try {
        const { mountHero } = await import("@/lib/three/heroScene");
        if (cancelled || !canvas.current) return;
        handle = mountHero(canvas.current);
        setState("live");
      } catch {
        setState("failed");
      }
    };
    const wake = () => void start();
    function stopWaiting() {
      clearTimeout(timer);
      for (const sign of SIGNS) window.removeEventListener(sign, wake);
    }
    const schedule = () => {
      for (const sign of SIGNS) window.addEventListener(sign, wake, { passive: true });
      timer = setTimeout(wake, IDLE_START_MS);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
      stopWaiting();
      handle?.dispose();
    };
  }, []);

  const live = state === "live";
  return (
    <div className="relative mx-auto aspect-[4/3] w-full max-w-md" data-testid="hero-visual" data-state={state} aria-hidden="true">
      <Image
        src="/hero-poster.webp"
        alt=""
        fill
        sizes="(min-width: 768px) 448px, 100vw"
        priority
        className={`object-contain ${live ? "invisible" : ""}`}
        data-testid="hero-poster"
      />
      <canvas ref={canvas} className={`absolute inset-0 h-full w-full touch-pan-y ${live ? "motion-fade-in" : "invisible"}`} />
    </div>
  );
}
