import { Badge } from './badge';

/** Marque une donnée fictive, créée par `pnpm db:seed`. */
export function DemoTag() {
  return (
    <Badge variant="secondary" title="Donnée fictive, pour la démonstration" className="align-[0.1em] text-muted-foreground">
      Démo
    </Badge>
  );
}

/** Après un nom : l'espace qui les sépare disparaît au retour à la ligne. */
export function InlineDemoTag() {
  return (
    <>
      <span className="text-lg leading-none"> </span>
      <DemoTag />
    </>
  );
}
