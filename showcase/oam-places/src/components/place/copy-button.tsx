'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from '@/components/keyframery/toast';

/** Un texte que l'on copie en le touchant. */
export function CopyButton({ text, label, children }: { text: string; label: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          toast('Copie refusée par le navigateur', { description: text, type: 'warning' });
        }
      }}
      className="group/copy inline-flex min-h-9 cursor-pointer items-center gap-2 text-left"
    >
      <span className="sr-only">{label} : </span>
      <span className="figures decoration-input underline-offset-4 group-hover/copy:underline">{children}</span>
      <Icon aria-hidden className={copied ? 'size-4 text-open' : 'size-4 text-muted-foreground'} />
      <span role="status" className="sr-only">
        {copied ? 'Copié' : ''}
      </span>
    </button>
  );
}
