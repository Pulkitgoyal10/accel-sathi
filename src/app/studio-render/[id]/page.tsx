import { notFound } from "next/navigation";
import { PRODUCT_MODEL_KIND } from "@/lib/three/models";
import { StudioCanvas } from "./StudioCanvas";

export const dynamic = "force-dynamic";

/** A hidden page for scripts/render-studio.mjs. It exists only on a server started with STUDIO_RENDER=1. */
export default async function StudioRenderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (process.env.STUDIO_RENDER !== "1") notFound();
  const kind = Object.hasOwn(PRODUCT_MODEL_KIND, id) ? PRODUCT_MODEL_KIND[id] : undefined;
  if (!kind && id !== "hero") notFound();
  return <StudioCanvas kind={kind} />;
}
