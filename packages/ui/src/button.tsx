import type { ButtonHTMLAttributes } from 'react';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** Placeholder primitive; the full design system lands in P0-40. */
export function Button({ className, type = 'button', ...props }: ButtonProps) {
  const classes = ['sh-button', className].filter(Boolean).join(' ');

  return <button className={classes} type={type} {...props} />;
}
