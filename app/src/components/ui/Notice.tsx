import type { ReactNode } from 'react';
import { Icon, type IconName } from '../Icon';

export type NoticeTone = 'error' | 'warning' | 'info' | 'success';

const ICON: Record<NoticeTone, IconName> = { error: 'circle-x', warning: 'alert', info: 'info', success: 'circle-check' };

/**
 * The product's one message box. The colour says how it feels (red: something failed, amber: heads up or needs a decision,
 * blue: for your information, green: it worked) and the icon says it too, so colour is never the only signal.
 * Errors and warnings are announced at once; info and success are announced politely.
 */
export function Notice({ tone, title, children, actions, label, className = '' }: { tone: NoticeTone; title?: string; children?: ReactNode; actions?: ReactNode; label?: string; className?: string }) {
  const urgent = tone === 'error' || tone === 'warning';
  return (
    <div className={`notice is-${tone} ${className}`} role={label ? 'alertdialog' : urgent ? 'alert' : 'status'} aria-label={label}>
      <Icon name={ICON[tone]} size={20} />
      <div className="notice-body">
        {title && <b className="notice-title">{title}</b>}
        {children && <div className="notice-text">{children}</div>}
        {actions && <div className="notice-actions">{actions}</div>}
      </div>
    </div>
  );
}
