import { FACTS } from './facts';
import { Reveal } from './Reveal';

const WORKS = [
  'Le Mali, essayé du début à la fin',
  'La recherche et les adresses, en cinq langues',
  'Les trajets à moto et en voiture, avec guidage',
  'Les tournées, les zones et les traces GPS',
  'La recherche dans Bamako sans connexion, et sa carte dans le navigateur',
  'Les SDK for JavaScript et for Flutter, avec toute l’API',
];
const MISSING = [
  `Les ${FACTS.countries - 1} autres pays : au catalogue, pas encore essayés`,
  'Le trafic en direct : seules les vitesses de votre propre flotte sont prises en compte',
  'Les trajets sans connexion',
  'La carte téléchargée sur un vrai téléphone : construite, pas encore essayée',
  'Les SDK sur npm et pub.dev : on les installe depuis le dossier du projet',
  'Des limites de quartiers officielles : beaucoup sont estimées',
  'Le code en accès public : il sera ouvert sous licence Apache 2.0',
  'Les premiers utilisateurs : votre avis compte double',
];

export function State() {
  return (
    <section id="etat" className="section" data-tone="ivory">
      <Reveal className="section-head"><h2 data-in>Où on en est, sans embellir.</h2></Reveal>
      <div className="state">
        <Reveal>
          <h3 data-in>Ça marche</h3>
          <ul>{WORKS.map((text) => <li key={text} data-in>{text}</li>)}</ul>
        </Reveal>
        <Reveal className="missing">
          <h3 data-in>Pas encore</h3>
          <ul>{MISSING.map((text) => <li key={text} data-in>{text}</li>)}</ul>
        </Reveal>
      </div>
    </section>
  );
}
