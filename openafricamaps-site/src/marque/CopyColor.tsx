'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

export function CopyColor({ color, t }: { color: string; t: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    await navigator.clipboard.writeText(color);
    setCopied(true);
  };
  return (
    <button type="button" className="kit-copy" onClick={() => void copy()} aria-label={`${t.copy} ${color}`}>
      <code>{color}</code>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span role="status" className="sr-only">{copied ? t.copied : ''}</span>
    </button>
  );
}
