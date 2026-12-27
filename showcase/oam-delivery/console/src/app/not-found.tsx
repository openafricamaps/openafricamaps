import Link from 'next/link';
import { Empty } from '@/components/page';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main id="contenu" className="py-16">
      <Empty
        motif="parcel"
        title="Rien à cette adresse"
        action={
          <Button asChild>
            <Link href="/">Revenir à l’accueil</Link>
          </Button>
        }
      >
        La page a changé de place, ou elle n’est pas à vous.
      </Empty>
    </main>
  );
}
