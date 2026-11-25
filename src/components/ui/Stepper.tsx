import { cn } from "@/lib/utils";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";

export interface Step {
  id: number;
  label: string;
  timeTarget: string;
}

export const JOURNEY_STEPS: Step[] = [
  { id: 1, label: "Business ID",    timeTarget: "Under 1 min" },
  { id: 2, label: "Sathi Advises",  timeTarget: "~3 min" },
  { id: 3, label: "Your Price",     timeTarget: "~5 min" },
  { id: 4, label: "Smart KYC",      timeTarget: "~10 min" },
  { id: 5, label: "Order Tracker",  timeTarget: "Live in 5–8 days" },
];

interface StepperProps {
  currentStep: number; // 1-based
  className?: string;
  /** When set, completed steps become buttons that go back to that step (E1). */
  onStepClick?: (stepId: number) => void;
  /** Accessible name for a completed step button, e.g. "Go back to Your Price". */
  goBackLabel?: (stepLabel: string) => string;
}

/**
 * Five equal columns that always fit the width (no sideways scroll, so no scrollable region
 * that a keyboard cannot reach). Only completed steps are buttons; future steps are plain text.
 */
export function Stepper({ currentStep, className, onStepClick, goBackLabel }: StepperProps) {
  return (
    <nav aria-label="Journey progress" className={cn("w-full", className)}>
      <ol className="grid grid-cols-5">
        {JOURNEY_STEPS.map((step, idx) => {
          const done = currentStep > step.id;
          const active = currentStep === step.id;
          const isLast = idx === JOURNEY_STEPS.length - 1;
          const clickable = done && !!onStepClick;

          const content = (
            <>
              <div
                className={cn(
                  "relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors",
                  done
                    ? "border-[var(--color-success)] bg-[var(--color-success)] text-white"
                    : active
                    ? "border-[var(--color-brand)] bg-[var(--color-brand)] text-white"
                    : "border-[var(--color-border)] bg-white text-[var(--color-muted)]"
                )}
                aria-current={active ? "step" : undefined}
              >
                {done ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : active ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
              </div>
              <span
                className={cn(
                  "mt-1 w-full break-words text-center text-[10px] leading-tight",
                  active ? "font-semibold text-[var(--color-ink)]" : "text-[var(--color-muted)]"
                )}
              >
                {step.label}
              </span>
              <span className="mt-0.5 w-full break-words text-center text-[9px] leading-tight text-[var(--color-muted)]">
                {step.timeTarget}
              </span>
            </>
          );

          return (
            <li key={step.id} className="relative flex min-w-0 flex-col items-center px-0.5">
              {/* Connector to the next step, drawn behind the circles */}
              {!isLast && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute left-1/2 top-4 h-0.5 w-full transition-colors",
                    done ? "bg-[var(--color-success)]" : "bg-[var(--color-border)]"
                  )}
                />
              )}
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onStepClick?.(step.id)}
                  aria-label={goBackLabel ? goBackLabel(step.label) : `Go back to ${step.label}`}
                  className="relative flex min-h-[44px] w-full flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]"
                >
                  {content}
                </button>
              ) : (
                <div className="relative flex w-full flex-col items-center">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
