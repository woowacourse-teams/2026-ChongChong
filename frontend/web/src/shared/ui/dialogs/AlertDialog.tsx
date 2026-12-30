import { tokens, typography } from '../../../styles/global';
import type { CSSProperties } from 'react';
import type { DialogProps } from './Dialog';
import Dialog from './Dialog';

interface AlertDialogProps extends Omit<DialogProps, 'actions' | 'role'> {
  onClose: () => void;
  closeButton: React.ReactNode;
}

const closeButtonStyle = {
  ...typography.button,
  fontWeight: tokens.fontWeight.semibold,
  display: 'flex',
  flex: 1,
  justifyContent: 'center',
  alignItems: 'center',
  padding: `${tokens.spacing[3]} ${tokens.spacing[5]}`,
  background: 'transparent',
  border: 'none',
  borderRadius: `0 0 ${tokens.radius.lg} ${tokens.radius.lg}`,
  color: tokens.text.brand,
  cursor: 'pointer',
} satisfies CSSProperties;

export default function AlertDialog({
  title,
  description,
  onClose,
  closeButton,
}: AlertDialogProps) {
  return (
    <Dialog
      role="alertdialog"
      title={title}
      description={description}
      onClose={onClose}
      actions={closeButton}
    />
  );
}

AlertDialog.CloseButton = function CloseButton({
  children,
  ...props
}: React.ComponentProps<'button'>) {
  return (
    <button type="button" css={closeButtonStyle} {...props}>
      {children}
    </button>
  );
};
