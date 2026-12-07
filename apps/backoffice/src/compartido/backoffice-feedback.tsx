import type { ReactNode } from 'react';
import './backoffice-feedback.css';

export function BusyLabel({
  busy,
  loading,
  children,
}: {
  busy: boolean;
  loading: string;
  children: ReactNode;
}) {
  return busy ? (
    <span className="backoffice-busy">
      <span className="backoffice-spinner" aria-hidden="true" />
      {loading}
    </span>
  ) : (
    children
  );
}

export function LoadingStatus({ children }: { children: string }) {
  return (
    <p role="status">
      <BusyLabel busy loading={children}>
        {children}
      </BusyLabel>
    </p>
  );
}
