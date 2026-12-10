import type { ReactNode } from 'react';

import { Button } from './button';

export interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
}

export function Modal({ open, title, children, onClose, footer }: ModalProps) {
  if (!open) return null;

  return (
    <div
      className="sh-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sh-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sh-modal-header">
          <h2 className="sh-h2">{title}</h2>
        </div>
        <div className="sh-modal-body">{children}</div>
        <div className="sh-modal-footer">
          {footer ?? (
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
