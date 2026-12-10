import type { HTMLAttributes } from 'react';

function cx(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(' ');
}

export function Heading({
  level = 1,
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { level?: 1 | 2 | 3 }) {
  const Tag = `h${level}` as const;
  return <Tag className={cx(`sh-h${level}`, className)} {...props} />;
}

export function Text({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cx('sh-text', className)} {...props} />;
}

export function MutedText({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cx('sh-text-muted', className)} {...props} />;
}
