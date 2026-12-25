import { Closing } from '@/accueil/Closing';
import { Families } from '@/accueil/Families';
import { Feedback } from '@/accueil/Feedback';
import { Footer } from '@/accueil/Footer';
import { Header } from '@/accueil/Header';
import { Here } from '@/accueil/Here';
import { Install } from '@/accueil/Install';
import { Jobs } from '@/accueil/Jobs';
import { Languages } from '@/accueil/Languages';
import { Power } from '@/accueil/Power';
import { Screens } from '@/accueil/Screens';
import { Stage } from '@/accueil/Stage';
import { State } from '@/accueil/State';
import { Vision } from '@/accueil/Vision';
import { nextCountries } from '@/avis';

export default function HomePage() {
  return (
    <>
      <Header />
      <main id="contenu">
        <Stage />
        <Power />
        <Families />
        <Screens />
        <Jobs />
        <Here />
        <Languages />
        <Vision />
        <Install />
        <State />
        <Feedback countries={nextCountries()} />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
