import { cn } from "@/lib/utils";
import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: "sm" | "md" | "lg";
  shadow?: boolean;
}

export function Card({ className, padding = "md", shadow = true, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "bg-[var(--color-card)] rounded-[var(--radius-card)] border border-[var(--color-border)]",
        shadow && "shadow-sm",
        padding === "sm" && "p-4",
        padding === "md" && "p-5",
        padding === "lg" && "p-6",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
