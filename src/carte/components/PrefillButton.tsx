import { Sparkles } from 'lucide-react';
import { Button } from './ui';

/** Fills a list with an example, to try a screen without preparing a file. */
export function PrefillButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}><Sparkles size={18} aria-hidden /> Préremplir</Button>;
}
