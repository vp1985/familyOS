import * as React from "react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-slate-950 text-white shadow-sm hover:bg-slate-800",
  secondary: "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50",
  ghost: "bg-transparent text-slate-600 hover:bg-slate-100",
  danger: "bg-white text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50",
};

const sizes = {
  md: "min-h-11 px-4 py-2 text-sm lg:min-h-10",
  sm: "min-h-9 px-3 py-1 text-xs lg:min-h-8",
};

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  children: React.ReactNode;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function buttonClasses({ variant = "primary", size = "md" }: { variant?: keyof typeof variants; size?: keyof typeof sizes } = {}) {
  return cn(
    "inline-flex items-center justify-center rounded-2xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 lg:rounded-xl",
    variants[variant],
    sizes[size],
  );
}

export function Button({ asChild, className, children, variant, size, ...props }: ButtonProps) {
  const classes = buttonClasses({ variant, size });
  if (asChild && React.isValidElement<{ className?: string }>(children)) {
    return React.cloneElement(children, {
      className: cn(classes, children.props.className, className),
    });
  }

  return (
    <button className={cn(classes, className)} {...props}>
      {children}
    </button>
  );
}
