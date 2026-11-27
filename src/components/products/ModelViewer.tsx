"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/context/LocaleContext";
import { deviceFallback, type FallbackReason } from "@/lib/three/capability";
import type { ModelKind } from "@/lib/three/models";

type State = FallbackReason | "loading" | "live" | "failed";

/** The 3D model of one product, or its studio picture where 3D is not a good idea. */
export function ModelViewer({ productId, productName, kind }: { productId: string; productName: string; kind: ModelKind }) {
  const { t } = useLocale();
  // A state callback, not a ref: inside a sheet the canvas appears after the first effect run.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const handle = useRef<{ reset(): void; dispose(): void }>(undefined);
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    if (!canvas) return;
    let cancelled = false;
    void (async () => {
      const reason = deviceFallback();
      if (reason) return setState(reason);
      try {
        const { mountViewer } = await import("@/lib/three/viewer");
        if (cancelled) return;
        handle.current = mountViewer(canvas, kind);
        setState("live");
      } catch {
        setState("failed");
      }
    })();
    return () => {
      cancelled = true;
      handle.current?.dispose();
      handle.current = undefined;
    };
  }, [canvas, kind]);

  const still = state !== "loading" && state !== "live";
  return (
    <div className="space-y-3" data-testid="model-viewer" data-state={state}>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card)] bg-[var(--color-bg)]">
        {still ? (
          <Image
            src={`/products/${productId}/studio.webp`}
            alt={t("pdp.studioAlt", { name: productName })}
            fill
            sizes="(min-width: 768px) 512px, 100vw"
            className="object-contain"
            data-testid="model-fallback"
          />
        ) : (
          <canvas
            ref={setCanvas}
            className="absolute inset-0 h-full w-full touch-none"
            role="img"
            aria-label={t("pdp.modelAlt", { name: productName })}
          />
        )}
        {state === "loading" && (
          <p role="status" className="absolute inset-x-0 bottom-3 text-center text-sm text-[var(--color-muted)]">
            {t("general.loading")}
          </p>
        )}
      </div>
      <p className="text-xs text-[var(--color-muted)]">{t(still ? "pdp.modelStill" : "pdp.modelHint")}</p>
      {state === "live" && (
        <Button type="button" variant="outline" className="min-h-[44px] w-full text-sm" onClick={() => handle.current?.reset()}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t("pdp.modelReset")}
        </Button>
      )}
    </div>
  );
}
