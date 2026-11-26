"use client";

/** shadcn/ui Sheet (a Radix dialog that slides from an edge), with the Sathi theme tokens. */
import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;

const sheetVariants = cva("fixed z-50 flex flex-col gap-3 overflow-y-auto bg-white p-4 shadow-2xl", {
  variants: {
    side: {
      right: "inset-y-0 right-0 w-[min(20rem,100vw)] pb-[calc(1rem+env(safe-area-inset-bottom))]",
      bottom:
        "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-[var(--radius-card)] pb-[calc(1rem+env(safe-area-inset-bottom))] md:mx-auto md:max-w-lg",
    },
  },
  defaultVariants: { side: "right" },
});

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  title: string;
  closeLabel: string;
}

export const SheetContent = React.forwardRef<React.ComponentRef<typeof SheetPrimitive.Content>, SheetContentProps>(
  ({ side, className, title, closeLabel, children, ...props }, ref) => (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <SheetPrimitive.Content ref={ref} className={cn(sheetVariants({ side }), className)} aria-describedby={undefined} {...props}>
        <div className="flex items-center justify-between gap-3">
          <SheetPrimitive.Title className="text-base font-bold text-[var(--color-ink)]">{title}</SheetPrimitive.Title>
          <SheetPrimitive.Close
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-bg)]"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </SheetPrimitive.Close>
        </div>
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  )
);
SheetContent.displayName = "SheetContent";
