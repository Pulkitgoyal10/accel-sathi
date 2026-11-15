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
}

export function Stepper({ currentStep, className }: StepperProps) {
  return (
    <nav
      aria-label="Journey progress"
      role="region"
      tabIndex={0}
      className={cn("w-full overflow-x-auto", className)}
    >
      <ol className="flex min-w-max items-start gap-0">
        {JOURNEY_STEPS.map((step, idx) => {
          const done = currentStep > step.id;
          const active = currentStep === step.id;
          const isLast = idx === JOURNEY_STEPS.length - 1;
          return (
            <li key={step.id} className="flex items-start">
              <div className="flex flex-col items-center">
                {/* Circle */}
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors",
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
                {/* Label */}
                <span
                  className={cn(
                    "mt-1 max-w-[72px] text-center text-[10px] leading-tight",
                    active ? "font-semibold text-[var(--color-ink)]" : "text-[var(--color-muted)]"
                  )}
                >
                  {step.label}
                </span>
                <span className="mt-0.5 max-w-[72px] text-center text-[9px] leading-tight text-[var(--color-muted)]">
                  {step.timeTarget}
                </span>
              </div>
              {/* Connector line */}
              {!isLast && (
                <div
                  className={cn(
                    "mt-4 h-0.5 w-8 flex-shrink-0 transition-colors",
                    done ? "bg-[var(--color-success)]" : "bg-[var(--color-border)]"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
