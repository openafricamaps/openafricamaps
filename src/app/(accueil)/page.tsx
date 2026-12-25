import { Closing } from '@/accueil/Closing';
import { Footer } from '@/accueil/Footer';
import { Header } from '@/accueil/Header';
import { Install } from '@/accueil/Install';
import { Languages } from '@/accueil/Languages';
import { Problems } from '@/accueil/Problems';
import { Screens } from '@/accueil/Screens';
import { Stage } from '@/accueil/Stage';
import { State } from '@/accueil/State';
import { Vision } from '@/accueil/Vision';

export default function HomePage() {
  return (
    <>
      <Header />
      <main id="contenu">
        <Stage />
        <Problems />
        <Vision />
        <Languages />
        <Screens />
        <Install />
        <State />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
