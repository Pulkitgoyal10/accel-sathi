"use client";

import React, { useEffect } from "react";
import { SimulatedLive } from "@/components/impact/SimulatedLive";
import { DeploymentPanel } from "@/components/impact/DeploymentPanel";
import { ScenarioLab } from "@/components/impact/ScenarioLab";
import { CaseEvidence } from "@/components/impact/CaseEvidence";
import { useLocale } from "@/context/LocaleContext";

/** Three clearly labelled views that move (simulated, this deployment, model), then the case. */
export default function ImpactPage() {
  const { t } = useLocale();

  useEffect(() => {
    document.title = "Impact · Accel Sathi";
  }, []);

  return (
    <div className="container py-6 max-w-5xl space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)] tracking-tight">{t("impact.title")}</h1>
        <p className="text-sm text-[var(--color-muted)] max-w-3xl">{t("impact.subtitle")}</p>
      </header>
      <SimulatedLive />
      <DeploymentPanel />
      <ScenarioLab />
      <CaseEvidence />
    </div>
  );
}
