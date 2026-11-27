"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import useEmblaCarousel from "embla-carousel-react";
import { Box, ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import type { DetailImage } from "@/lib/productDetail";
import { PRODUCT_MODEL_KIND } from "@/lib/three/models";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/Sheet";
import { ModelViewer } from "./ModelViewer";

const round =
  "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-white text-[var(--color-ink)] shadow-sm focus-visible:outline-2 focus-visible:outline-[var(--color-brand)] disabled:opacity-40";

const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function ProductGallery({ productId, images, productName }: { productId: string; images: DetailImage[]; productName: string }) {
  const kind = PRODUCT_MODEL_KIND[productId];
  const { t } = useLocale();
  const [viewport, embla] = useEmblaCarousel({ loop: false });
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState<number | null>(null);
  const [magnified, setMagnified] = useState(false);

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => setIndex(embla.selectedScrollSnap());
    onSelect();
    embla.on("select", onSelect).on("reInit", onSelect);
    return () => {
      embla.off("select", onSelect).off("reInit", onSelect);
    };
  }, [embla]);

  const go = useCallback((i: number) => embla?.scrollTo(i, reducedMotion()), [embla]);
  const position = t("pdp.photoPosition", { n: index + 1, total: images.length });

  return (
    <section aria-label={t("pdp.gallery")} className="space-y-2" data-testid="gallery">
      <div
        ref={viewport}
        className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-white"
      >
        <div className="flex touch-pan-y">
          {images.map((image, i) => (
            <div key={image.src} className="min-w-0 flex-[0_0_100%]" aria-hidden={i !== index}>
              <button
                type="button"
                className="block w-full cursor-zoom-in"
                tabIndex={i === index ? 0 : -1}
                onClick={() => {
                  setMagnified(false);
                  setZoomed(i);
                }}
                aria-label={t("pdp.zoomPhoto", { n: i + 1 })}
              >
                <Image
                  src={image.src}
                  alt={`${productName} (${i + 1})`}
                  width={1200}
                  height={800}
                  sizes="(min-width: 1024px) 560px, 100vw"
                  className="h-auto w-full aspect-[3/2] object-cover"
                  priority={i === 0}
                  {...(image.blur ? { placeholder: "blur" as const, blurDataURL: image.blur } : {})}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className={round} onClick={() => go(index - 1)} disabled={index === 0} aria-label={t("pdp.prevPhoto")}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="min-w-14 text-center text-sm text-[var(--color-muted)]" aria-live="polite" data-testid="gallery-position">
            {position}
          </span>
          <button
            type="button"
            className={round}
            onClick={() => go(index + 1)}
            disabled={index === images.length - 1}
            aria-label={t("pdp.nextPhoto")}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {kind && (
          <Sheet>
            <SheetTrigger
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--color-brand)] bg-white px-3 text-xs font-semibold text-[#B30022]"
              data-testid="view-3d"
            >
              <Box className="h-4 w-4" aria-hidden="true" />
              {t("pdp.view3d")}
            </SheetTrigger>
            <SheetContent side="bottom" title={productName} closeLabel={t("pdp.close")}>
              <ModelViewer productId={productId} productName={productName} kind={kind} />
            </SheetContent>
          </Sheet>
        )}
      </div>
      <p className="text-xs text-[var(--color-muted)]">{t("products.photoNote")}</p>

      <Dialog open={zoomed !== null} onOpenChange={(open) => !open && setZoomed(null)}>
          <DialogContent
            overlayClassName="bg-black"
            className="inset-0 left-0 top-0 flex w-full max-w-none translate-x-0 flex-col gap-2 rounded-none bg-transparent p-3 shadow-none"
            aria-describedby={undefined}
          >
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="truncate text-sm font-bold text-white">{productName}</DialogTitle>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={round}
                  onClick={() => setMagnified((m) => !m)}
                  aria-pressed={magnified}
                  aria-label={magnified ? t("pdp.zoomOut") : t("pdp.zoomIn")}
                >
                  {magnified ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
                </button>
                <DialogClose className={round} aria-label={t("pdp.close")}>
                  <X className="h-5 w-5" />
                </DialogClose>
              </div>
            </div>
            {zoomed !== null && (
              // Magnified, the photo is wider than the screen and can be panned by scrolling.
              <div className="flex flex-1 items-center overflow-auto" tabIndex={0} data-testid="zoom-area">
                {/* eslint-disable-next-line @next/next/no-img-element -- the pre-built 1200 px file, shown at natural detail */}
                <img
                  src={images[zoomed].src.replace(/\.webp$/, "-1200.webp")}
                  alt={`${productName} (${zoomed + 1})`}
                  className={magnified ? "m-auto w-[250%] max-w-none" : "m-auto max-h-full w-full object-contain"}
                />
              </div>
            )}
          </DialogContent>
      </Dialog>
    </section>
  );
}
