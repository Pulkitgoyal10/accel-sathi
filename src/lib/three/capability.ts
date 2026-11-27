/** Decides whether a device gets 3D or the still picture. */
export interface DeviceSignals {
  reducedMotion: boolean;
  saveData: boolean;
  /** navigator.deviceMemory in GB; browsers that do not say are given the benefit of the doubt. */
  deviceMemory: number | undefined;
  webgl: boolean;
}

export type FallbackReason = "reduced_motion" | "save_data" | "low_memory" | "no_webgl";

export function fallbackReason(signals: DeviceSignals): FallbackReason | null {
  if (signals.reducedMotion) return "reduced_motion";
  if (signals.saveData) return "save_data";
  if (signals.deviceMemory !== undefined && signals.deviceMemory <= 2) return "low_memory";
  if (!signals.webgl) return "no_webgl";
  return null;
}

function hasWebGl(): boolean {
  try {
    // A device that could only draw 3D in software counts as having none: it would stutter.
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export function readDeviceSignals(): DeviceSignals {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const reducedMotion = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const saveData = !!nav.connection?.saveData;
  const deviceMemory = nav.deviceMemory;
  // A WebGL context is only created when nothing else has ruled 3D out.
  const cheap = { reducedMotion, saveData, deviceMemory, webgl: true };
  return fallbackReason(cheap) ? cheap : { ...cheap, webgl: hasWebGl() };
}

export const deviceFallback = (): FallbackReason | null => fallbackReason(readDeviceSignals());
