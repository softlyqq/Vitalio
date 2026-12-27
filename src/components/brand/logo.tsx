import { cn } from "@/lib/cn";

/** Мінімалістичний геометричний знак Vitalio: строгий монохромний квадрат із точним V-імпульсом. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
      fill="none"
    >
      <rect width="36" height="36" rx="8" fill="var(--ink)" />
      <path
        d="M11 12.5L18 24.5L25 12.5"
        stroke="var(--bg)"
        strokeWidth="2.75"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-base font-semibold tracking-[-0.03em] text-ink">Vitalio</span>
    </span>
  );
}
