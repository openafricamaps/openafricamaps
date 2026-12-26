import { Sparkles } from 'lucide-react';
import { Button } from './ui';
import { tr } from '../lib/i18n';

/** Fills a list with an example, to try a screen without preparing a file. */
export function PrefillButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}><Sparkles size={18} aria-hidden /> {tr('Fill in an example', 'Préremplir')}</Button>;
}
