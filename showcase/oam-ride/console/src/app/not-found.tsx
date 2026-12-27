import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-3 p-8 sm:p-16">
      <span className="text-foreground/25 checker w-24" />
      <h1 className="text-5xl">Cette rue n’existe pas</h1>
      <p className="text-muted-foreground max-w-prose text-lg">
        La page a été déplacée, ou la course et le chauffeur demandés n’existent plus.
      </p>
      <Button asChild className="mt-2 h-11 px-5 font-semibold">
        <Link href="/">Revenir au direct</Link>
      </Button>
    </main>
  );
}
