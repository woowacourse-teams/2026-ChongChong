import { ReactNode } from 'react';
import { RestoreProcess } from './useDraftForm';

interface DraftRestoreProps {
  trigger: ReactNode;
  children: ReactNode;
  process: RestoreProcess;
}

export default function DraftRestore({ trigger, children, process }: DraftRestoreProps) {
  if (process === 'pending') return trigger;

  return children;
}
