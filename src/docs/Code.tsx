import type { Lang } from '@/langue';
import { CopyButton } from './CopyButton';
import { DOCS } from './texts';

const WORDS = /^(import|from|const|let|new|await|async|return|if|else|for|do|while|try|catch|on|switch|case|default|final|true|false|null|undefined|instanceof|curl)$/;
const TOKENS = /(\/\/[^\n]*|#(?= )[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\b\d[\d_.]*\b|\b[a-zA-Z]+\b)/;

/** Colours for the comments, the texts, the numbers and the main words. */
function paint(code: string) {
  return code.split(TOKENS).map((part, i) => {
    if (i % 2 === 0) return part;
    const kind = /^(\/\/|# )/.test(part) ? 'comment' : /^["'`]/.test(part) ? 'string' : /^\d/.test(part) ? 'number' : WORDS.test(part) ? 'word' : null;
    return kind ? <span key={i} className={kind}>{part}</span> : part;
  });
}

export function Code({ lang, code, label }: { lang: Lang; code: string; label: string }) {
  return (
    <div className="code">
      <pre tabIndex={0} aria-label={label}><code>{paint(code)}</code></pre>
      <CopyButton text={code} copy={DOCS[lang].copy} copied={DOCS[lang].copied} />
    </div>
  );
}
