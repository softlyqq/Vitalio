import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Строга панель з тонким контуром 1px без зайвих тіней. */
export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn("rounded-card border border-line bg-surface p-5", className)}
      {...props}
    />
  );
}

interface CardHeaderProps {
  title: string;
  titleId: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, titleId, icon, action, className }: CardHeaderProps) {
  return (
    <header className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 id={titleId} className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted">
        {icon}
        {title}
      </h2>
      {action}
    </header>
  );
}
