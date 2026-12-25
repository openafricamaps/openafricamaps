import { FACTS } from './facts';
import { Reveal } from './Reveal';

const WORKS = [
  'Le Mali, essayé du début à la fin',
  'La recherche et les adresses, en cinq langues',
  'Les trajets à moto et en voiture, avec guidage',
  'Les tournées, les zones et les traces GPS',
  'La carte et la recherche de Bamako sans connexion',
];
const MISSING = [
  `Les ${FACTS.countries - 1} autres pays : au catalogue, pas encore essayés`,
  'Le trafic en direct : seules les vitesses de votre propre flotte sont prises en compte',
  'Les trajets sans connexion',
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
