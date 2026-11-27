"use client";

import { useEffect, useRef, useState } from "react";
import type { ModelKind } from "@/lib/three/models";

/** One still frame at 1200 x 900. Without a kind it draws the home page scene. */
export function StudioCanvas({ kind }: { kind?: ModelKind }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let handle: { dispose(): void } | undefined;
    void (async () => {
      if (!canvas.current) return;
      if (kind) handle = (await import("@/lib/three/viewer")).mountViewer(canvas.current, kind, { still: true });
      else handle = (await import("@/lib/three/heroScene")).mountHero(canvas.current, { still: true });
      setReady(true);
    })();
    return () => handle?.dispose();
  }, [kind]);

  return (
    <div className="fixed left-0 top-0 z-[100] h-[900px] w-[1200px] bg-white" data-ready={ready} data-testid="studio">
      <canvas ref={canvas} id="studio-canvas" style={{ width: 1200, height: 900 }} />
    </div>
  );
}
