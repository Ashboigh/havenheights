import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  className,
  type = 'button',
  variant = 'primary',
  size = 'md',
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'sh-button',
        variant !== 'primary' && `sh-button--${variant}`,
        size !== 'md' && `sh-button--${size}`,
        className,
      )}
      type={type}
      {...props}
    />
  );
}
