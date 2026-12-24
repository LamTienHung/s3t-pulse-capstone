import type { DossierStatus } from '../../schemas/dossier';

// Text badge: the status is written out, never shown by color alone (WCAG 1.4.1)
export function StatusBadge({ status }: { status: DossierStatus }) {
  return <span className={`status-badge status-badge--${status}`}>{status}</span>;
}