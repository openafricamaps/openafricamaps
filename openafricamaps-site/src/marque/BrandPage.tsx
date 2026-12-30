import type { Metadata } from 'next';
import Image from 'next/image';
import { Footer } from '@/accueil/Footer';
import { Header } from '@/accueil/Header';
import { Logo, POINT, QUARTER } from '@/accueil/Logo';
import { Reveal } from '@/accueil/Reveal';
import { homeTexts } from '@/accueil/texts';
import { inLang, type Lang } from '@/langue';
import { CopyColor } from './CopyColor';
import './marque.css';
import scenes from './planche.webp';
import { brandTexts, COLORS, FOLDERS, FONTS, KIT, LOGOS, MORE_COLORS } from './texts';

export function brandMetadata(lang: Lang): Metadata {
  const { title, description } = brandTexts(lang);
  return {
    title,
    description,
    alternates: { canonical: inLang(lang, '/brand'), languages: { en: '/brand', fr: '/fr/brand', 'x-default': '/brand' } },
    openGraph: { title, description, locale: lang === 'en' ? 'en_US' : 'fr_FR', type: 'website', images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'OpenAfricaMaps' }] },
  };
}

const GRID = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** The horizontal file, measured in its own units: the logo starts 12 from its edge, and its point is 35.4 wide. */
const FILE = { width: 519, height: 124 };
const DRAWN = { x: 12, y: 12, width: 495, height: 100 };
const X = 35.4;
const MIDDLE = { x: FILE.width / 2, y: FILE.height / 2 };
/** The point, laid in the margin on each side. */
const RULERS = [[MIDDLE.x, DRAWN.y - X / 2], [MIDDLE.x, DRAWN.y + DRAWN.height + X / 2], [DRAWN.x - X / 2, MIDDLE.y], [DRAWN.x + DRAWN.width + X / 2, MIDDLE.y]];

export function BrandPage({ lang }: { lang: Lang }) {
  const t = brandTexts(lang);
  const home = homeTexts(lang);
  return (
    <>
      <Header lang={lang} t={{ ...home.header, ...t.header }} home={inLang(lang, '/')} />
      <main id="content">
        <section className="kit-hero" data-tone="night">
          <Reveal className="kit-hero-text">
            <h1 data-in>{t.hero.title}</h1>
            <p data-in>{t.hero.text}</p>
            <p data-in className="actions">
              <a href={`${KIT}/archive/refs/heads/main.zip`} className="button">{t.hero.download}</a>
              <a href={KIT} className="button button-quiet kit-quiet">{t.hero.source}</a>
            </p>
          </Reveal>
          <Reveal className="kit-drawing">
            <svg viewBox="-0.1 -0.1 8.2 9.1" aria-hidden>
              <g className="kit-grid">
                {GRID.map((at) => <path key={at} data-draw d={`M${at} 0V8M0 ${at}H8`} />)}
              </g>
              <path d={QUARTER} fill="currentColor" />
              <g className="kit-measure">
                <path data-draw d="M3.4 4.2V8.6M5.6 4.2V8.6" />
                <path data-draw d="M3.4 8.45H5.6" />
              </g>
              <path data-point d={POINT} fill="#C4502A" />
              <text x="4.5" y="8.98" textAnchor="middle">X</text>
            </svg>
          </Reveal>
        </section>

        <section className="section" data-tone="ivory">
          <Reveal className="section-head"><h2 data-in>{t.logos.title}</h2></Reveal>
          <p className="kit-lead">{t.logos.text}</p>
          <ul className="kit-logos">
            {LOGOS.map(({ file, on }, i) => {
              const [name, use] = t.logos.list[i];
              return (
                <li key={file}>
                  {/* An SVG of a few kilobytes: nothing for next/image to shrink. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className={`kit-plate is-${on}`}><img src={`/marque/${file}.svg`} alt="" loading="lazy" /></div>
                  <div className="kit-logo">
                    <div><h3>{name}</h3><p>{use}</p></div>
                    <p className="kit-files">
                      {['svg', 'png'].map((type) => <a key={type} href={`/marque/${file}.${type}`} download={`openafricamaps-${file}.${type}`} aria-label={`${t.logos.download} ${name}, ${type.toUpperCase()}`}>{type.toUpperCase()}</a>)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="section kit-rules-section" data-tone="ivory">
          <Reveal className="section-head"><h2 data-in>{t.rules.title}</h2></Reveal>
          <div className="kit-rules">
            <Reveal className="kit-space">
              <svg viewBox={`${DRAWN.x - X - 1} ${DRAWN.y - X - 1} ${DRAWN.width + 2 * X + 2} ${DRAWN.height + 2 * X + 2}`} aria-hidden>
                <image href="/marque/horizontal-clair.svg" {...FILE} />
                <rect x={DRAWN.x - X} y={DRAWN.y - X} width={DRAWN.width + 2 * X} height={DRAWN.height + 2 * X} />
                <rect {...DRAWN} className="is-inner" />
                {RULERS.map(([x, y]) => <g key={`${x} ${y}`}><circle data-point cx={x} cy={y} r={X / 2} /><text x={x} y={y + 5} textAnchor="middle">X</text></g>)}
              </svg>
              <h3 data-in>{t.rules.space[0]}</h3>
              <p data-in>{t.rules.space[1]}</p>
            </Reveal>
            <Reveal className="kit-sizes">
              <div className="kit-real" aria-hidden>
                <svg viewBox={`${DRAWN.x} ${DRAWN.y} ${DRAWN.width} ${DRAWN.height}`} width="120"><image href="/marque/horizontal-clair.svg" {...FILE} /></svg>
                <Logo size={16} />
              </div>
              <h3 data-in>{t.rules.sizes[0]}</h3>
              <p data-in>{t.rules.sizes[1]}</p>
              <h3 data-in>{t.rules.rights[0]}</h3>
              <p data-in>{t.rules.rights[1]}</p>
            </Reveal>
          </div>
        </section>

        <section className="section kit-colors-section" data-tone="ivory">
          <Reveal className="section-head"><h2 data-in>{t.colors.title}</h2></Reveal>
          <p className="kit-lead">{t.colors.text}</p>
          <ul className="kit-colors">
            {COLORS.map((color, i) => (
              <li key={color} style={{ background: color }}>
                <div><h3>{t.colors.list[i][0]}</h3><p>{t.colors.list[i][1]}</p></div>
                <CopyColor color={color} t={t.colors} />
              </li>
            ))}
          </ul>
          <ul className="kit-more">
            {MORE_COLORS.map((color, i) => (
              <li key={color}>
                <span style={{ background: color }} aria-hidden />
                <div><h3>{t.colors.more[i][0]}</h3><p>{t.colors.more[i][1]}</p><CopyColor color={color} t={t.colors} /></div>
              </li>
            ))}
          </ul>
          <ul className="kit-never">{t.colors.never.map((text) => <li key={text}>{text}</li>)}</ul>
        </section>

        <section className="section" data-tone="night">
          <Reveal className="section-head"><h2 data-in>{t.fonts.title}</h2></Reveal>
          <ul className="kit-fonts">
            {FONTS.map(({ name, href }, i) => (
              <li key={name}>
                <div><h3><a href={href}>{name}</a></h3><p>{t.fonts.list[i][0]}</p></div>
                <p className="kit-specimen" style={{ fontFamily: `'${name}'`, fontWeight: i === 0 ? 600 : 400 }}>{t.fonts.list[i][1]}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="section" data-tone="ivory">
          <Reveal className="section-head"><h2 data-in>{t.use.title}</h2></Reveal>
          <figure className="kit-scenes">
            <Image src={scenes} alt={t.use.alt} sizes="(max-width: 899px) 100vw, 92vw" />
            <figcaption>{t.use.note}</figcaption>
          </figure>
        </section>

        <section className="section kit-end" data-tone="night">
          <Reveal>
            <h2 data-in>{t.kit.title}</h2>
            <p data-in>{t.kit.text}</p>
            <p data-in className="actions"><a href={`${KIT}/archive/refs/heads/main.zip`} className="button">{t.hero.download}</a></p>
          </Reveal>
          <ul className="kit-folders">
            {FOLDERS.map((path, i) => <li key={path}><a href={`${KIT}/${path}`}>{t.kit.list[i][0]}</a><span>{t.kit.list[i][1]}</span></li>)}
          </ul>
        </section>
      </main>
      <Footer lang={lang} t={home.footer} home={inLang(lang, '/')} />
    </>
  );
}
