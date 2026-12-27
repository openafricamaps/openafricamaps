'use client';

import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/keyframery/alert-dialog';
import { Button } from './button';
import type { Look } from './button-styles';

/** Une question avant un geste qui compte, avec le nom du geste sur le bouton. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  look = 'primary',
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  action: string;
  look?: Look['look'];
  onConfirm: () => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogBackdrop />
      <AlertDialogContent className="rounded-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="title text-2xl font-[750]">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-[0.9375rem]">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <Button look="quiet" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button look={look} onClick={onConfirm}>
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
