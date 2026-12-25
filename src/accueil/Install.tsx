import { ADDRESSES } from './facts';
import { Reveal } from './Reveal';

export function Install() {
  return (
    <section id="installer" className="section install" data-tone="night">
      <Reveal className="install-text">
        <h2 data-in>Une commande, et le Mali est sur votre serveur.</h2>
        <p data-in>Le script télécharge les données du pays, prépare la carte, la recherche et les trajets, puis vérifie que tout répond. Prévoyez 8 Go de mémoire.</p>
        <p data-in>Vos applications interrogent ensuite une seule adresse. Une boîte à outils TypeScript est fournie, avec un champ d’adresse prêt à poser.</p>
      </Reveal>
      <Reveal className="terminal">
        <pre tabIndex={0} aria-label="Exemple : installer, puis demander une adresse">
          <code>
            <span data-in className="command">./scripts/install.sh ml</span>
            {'\n\n'}
            <span data-in className="command">curl &quot;localhost:3005/v1/geocode/reverse?at=12.64814,-7.95334&quot;</span>
            {'\n\n'}
            <span data-in>{'{\n  "locality": { "name": "Bougouba" },\n  "landmark": {\n    "name": "Marché de Bougouba",\n    "direction": "NE"\n  },\n'}</span>
            <span data-in className="bright">{`  "humanAddress": "${ADDRESSES[0].text}"\n`}</span>
            <span data-in>{'}'}</span>
          </code>
        </pre>
        <p className="note">Réponse réelle, raccourcie.</p>
      </Reveal>
    </section>
  );
}
