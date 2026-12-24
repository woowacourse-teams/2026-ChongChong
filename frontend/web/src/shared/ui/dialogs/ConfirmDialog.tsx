import { tokens, typography } from '../../../styles/global';
import type { CSSObject } from '@emotion/react';
import Dialog, { DialogProps } from './Dialog';

interface ConfirmDialogProps extends Omit<DialogProps, 'actions' | 'role'> {
  onClose: () => void;
  closeButton: React.ReactNode;
  confirmButton: React.ReactNode;
}

const actionButtonStyle = {
  ...typography.button,
  display: 'flex',
  flex: 1,
  justifyContent: 'center',
  alignItems: 'center',
  padding: `${tokens.spacing[3]} ${tokens.spacing[5]}`,
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  '&:focus': {
    outline: 'none',
  },
  '&:focus-visible': {
    background: tokens.bg.subtle,
  },
} satisfies CSSObject;

const closeButtonStyle = {
  ...actionButtonStyle,
  borderRadius: `0 0 0 ${tokens.radius.lg}`,
  color: tokens.text.secondary,
} satisfies CSSObject;

const confirmButtonStyle = {
  ...actionButtonStyle,
  fontWeight: tokens.fontWeight.semibold,
  borderLeft: tokens.border.neutral,
  borderRadius: `0 0 ${tokens.radius.lg} 0`,
  color: tokens.text.critical,
} satisfies CSSObject;

export default function ConfirmDialog({
  title,
  description,
  onClose,
  closeButton,
  confirmButton,
  closeDisabled,
}: ConfirmDialogProps) {
  return (
    <Dialog
      role="alertdialog"
      title={title}
      description={description}
      onClose={onClose}
      closeDisabled={closeDisabled}
      actions={
        <>
          {closeButton}
          {confirmButton}
        </>
      }
    />
  );
}

ConfirmDialog.CloseButton = function CloseButton({
  children,
  ...props
}: React.ComponentProps<'button'>) {
  return (
    <button type="button" css={closeButtonStyle} {...props}>
      {children}
    </button>
  );
};

ConfirmDialog.ConfirmButton = function ConfirmButton({
  children,
  ...props
}: React.ComponentProps<'button'>) {
  return (
    <button type="button" css={confirmButtonStyle} {...props}>
      {children}
    </button>
  );
};
