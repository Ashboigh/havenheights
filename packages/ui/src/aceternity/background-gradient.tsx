'use client';

import type { HTMLAttributes } from 'react';

import { cn } from '../cn';

export function BackgroundGradient({
  children,
  className,
  containerClassName,
}: {
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('relative p-[2px] group', containerClassName)}>
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500 opacity-60 blur-sm transition duration-500 group-hover:opacity-100" />
      <div className={cn('relative rounded-2xl bg-white', className)}>{children}</div>
    </div>
  );
}
