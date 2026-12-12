import type { ReactNode } from 'react';

import { BigButton } from './BigButton';
import { StepScreen } from './StepScreen';

interface Props {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/**
 * Separate confirmation screen for destructive actions (CLAUDE.md §4.11):
 * two buttons of the same size, with explicit text.
 */
export function ConfirmScreen({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy,
}: Props) {
  return (
    <StepScreen
      stepKey={`confirm-${title}`}
      title={title}
      onBack={onCancel}
      footer={
        <>
          <BigButton variant="secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </BigButton>
          <BigButton variant="primary" onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </BigButton>
        </>
      }
    >
      <div className="text-lg">{message}</div>
    </StepScreen>
  );
}
