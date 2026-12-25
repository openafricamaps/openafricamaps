import { Logo } from './Logo';

const COLUMNS = [
  { title: 'La page', links: [['#puissance', 'Ce qu’elle fait'], ['#familles', 'Les API'], ['#metiers', 'Les métiers'], ['#ici', 'Pensée pour ici'], ['#vision', 'La vision'], ['#etat', 'Où on en est'], ['#avis', 'Votre avis']] },
  { title: 'La carte', links: [['/carte#/explorer', 'Chercher'], ['/carte#/trajet', 'Trajet'], ['/carte#/tournee', 'Tournée'], ['/carte#/zones', 'Zones'], ['/carte#/hors-ligne', 'Hors ligne']] },
  { title: 'Développeurs', links: [['/docs', 'Documentation'], ['/docs/demarrer', 'Démarrer'], ['/docs/javascript', 'SDK for JavaScript'], ['/docs/flutter', 'SDK for Flutter'], ['/docs/migrer', 'Venir de Google Maps']] },
  { title: 'Les sources', links: [['https://www.openstreetmap.org/copyright', 'OpenStreetMap'], ['https://data.humdata.org/dashboards/cod', 'OCHA, limites administratives'], ['https://www.naturalearthdata.com/', 'Natural Earth, contours des pays']] },
];

export function Footer() {
  return (
    <footer className="footer" data-tone="night">
      <p className="brand"><Logo size={30} /><span>OpenAfricaMaps</span></p>
      {COLUMNS.map(({ title, links }) => (
        <nav key={title} aria-label={title}>
          <h2>{title}</h2>
          <ul>{links.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}</ul>
        </nav>
      ))}
      <p className="legal">Données © les contributeurs d’OpenStreetMap, sous licence ODbL. Les contours des pays sont simplifiés et n’expriment aucune position sur les frontières.</p>
    </footer>
  );
}
