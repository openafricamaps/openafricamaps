'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from '@/components/keyframery/toast';
import { Button } from '@/components/ui/button';

/** Un texte que l'on copie en le touchant. */
export function CopyButton({ text, label, children }: { text: string; label: string; children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast('Copie refusée par le navigateur', { description: text, type: 'warning' });
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <Button
      look="quiet"
      size="sm"
      onClick={() => void copy()}
      className="-ml-2 px-2 font-normal"
    >
      <span className="sr-only">{label} : </span>
      <span className="figures">{children}</span>
      <Icon aria-hidden className={copied ? 'text-open' : 'text-muted-foreground'} />
      <span role="status" className="sr-only">
        {copied ? 'Copié' : ''}
      </span>
    </Button>
  );
}
