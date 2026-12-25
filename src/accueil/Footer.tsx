import type { Lang } from '@/langue';
import { Logo } from './Logo';
import { NameScene } from './NameScene';
import { type HomeTexts, linkIn } from './texts';

export function Footer({ lang, t }: { lang: Lang; t: HomeTexts['footer'] }) {
  return (
    <footer className="footer" data-tone="night">
      <div className="footer-links">
        <p className="brand"><Logo size={26} /><span>OpenAfricaMaps</span></p>
        {t.columns.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(([href, label]) => <li key={href}><a href={linkIn(lang, href)}>{label}</a></li>)}</ul>
          </nav>
        ))}
      </div>
      <NameScene label={t.scene} pause={t.pause} play={t.play} />
      <p className="legal">{t.legal}</p>
    </footer>
  );
}
