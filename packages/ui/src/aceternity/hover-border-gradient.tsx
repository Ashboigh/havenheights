'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cn } from '../cn';

export function HoverBorderGradient({
  children,
  containerClassName,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  containerClassName?: string;
  className?: string;
}) {
  return (
    <button
      className={cn(
        'relative inline-flex rounded-full p-px overflow-hidden bg-transparent',
        containerClassName,
      )}
      type="button"
      {...props}
    >
      <span className="absolute inset-[-1000%] animate-[spin_3s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,#0f766e_0%,#99f6e4_50%,#0f766e_100%)]" />
      <span
        className={cn(
          'inline-flex h-full w-full items-center justify-center rounded-full bg-slate-950 px-6 py-2 text-sm font-medium text-white backdrop-blur-3xl',
          className,
        )}
      >
        {children}
      </span>
    </button>
  );
}
