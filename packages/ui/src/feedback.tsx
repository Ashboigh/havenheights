import type { HTMLAttributes, ReactNode } from 'react';

function cx(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(' ');
}

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  body?: string;
  action?: ReactNode;
}

export function EmptyState({ title, body, action, className, ...props }: EmptyStateProps) {
  return (
    <div className={cx('sh-empty', className)} {...props}>
      <p className="sh-empty-title">{title}</p>
      {body ? <p className="sh-empty-body">{body}</p> : null}
      {action ? <div style={{ marginTop: '1rem' }}>{action}</div> : null}
    </div>
  );
}

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  label?: string;
}

export function Spinner({ label = 'Loading', className, ...props }: SpinnerProps) {
  return (
    <span className={cx('sh-spinner', className)} role="status" aria-label={label} {...props} />
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="sh-loading" aria-live="polite">
      <Spinner label={label} />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: HTMLAttributes<HTMLDivElement>['style'];
}) {
  return <div className={cx('sh-skeleton', className)} style={style} aria-hidden="true" />;
}
