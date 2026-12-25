import Link from 'next/link';
import { Reveal } from './Reveal';

export function Install() {
  return (
    <section id="installer" className="section install" data-tone="night">
      <Reveal className="install-text">
        <h2 data-in>Une commande, et votre application a sa carte.</h2>
        <p data-in>Le script télécharge les données du pays, prépare la carte, la recherche et les trajets, puis vérifie que tout répond. Prévoyez 8 Go de mémoire.</p>
        <p data-in>Vos applications interrogent ensuite une seule adresse. Les SDK for JavaScript et for Flutter couvrent toute l’API, avec la carte, un champ d’adresse et le guidage prêts à poser. Une application écrite pour Google Maps ou Mapbox garde presque tout son code.</p>
        <p data-in className="actions"><Link href="/docs" className="button">Lire la documentation</Link></p>
      </Reveal>
      <Reveal className="terminal">
        <pre tabIndex={0} aria-label="Exemple : installer, puis ordonner une tournée">
          <code>
            <span data-in className="command">./scripts/install.sh ml</span>
            {'\n\n'}
            <span data-in className="command">curl &quot;localhost:3005/v1/routes/optimize?mode=motorcycle&amp;roundtrip=true&amp;waypoints=12.6392,-8.0028;12.6552,-7.9602;12.6585,-7.9905;12.6430,-7.9560&quot;</span>
            {'\n\n'}
            <span data-in>{'{\n  "route": {\n'}</span>
            <span data-in className="bright">{'    "distanceMeters": 17093,\n    "durationSeconds": 1615\n'}</span>
            <span data-in>{'  },\n'}</span>
            <span data-in className="bright">{'  "waypointOrder": [0, 3, 1, 2]\n'}</span>
            <span data-in>{'}'}</span>
          </code>
        </pre>
        <p className="note">Une tournée de quatre arrêts. Réponse réelle, raccourcie.</p>
      </Reveal>
    </section>
  );
}
