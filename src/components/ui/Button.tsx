import { cn } from "@/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import React from "react";

const buttonVariants = cva(
  // base — always applied
  [
    "inline-flex items-center justify-center gap-2 font-semibold",
    "transition-colors duration-150",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]",
    "disabled:opacity-50 disabled:pointer-events-none",
    "select-none",
  ].join(" "),
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--color-brand)] text-white hover:bg-[#C2001F] active:bg-[#A10019]",
        secondary:
          "bg-[var(--color-brand-tint)] text-[var(--color-brand)] hover:bg-[#fad5db] border border-[var(--color-brand)]",
        ghost:
          "bg-transparent text-[var(--color-ink)] hover:bg-[var(--color-border)]",
        outline:
          "bg-transparent border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-bg)]",
        danger:
          "bg-[var(--color-danger)] text-white hover:opacity-90",
      },
      size: {
        sm: "h-9 px-3 text-sm rounded-[var(--radius-btn)]",
        md: "h-11 px-5 text-base rounded-[var(--radius-btn)]",   // 44 px min tap
        lg: "h-14 px-6 text-lg rounded-[var(--radius-btn)] w-full", // sticky CTA
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled ?? loading}
        aria-busy={loading}
        {...props}
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
            {children}
          </span>
        ) : (
          children
        )}
      </Comp>
    );
  }
);
Button.displayName = "Button";
