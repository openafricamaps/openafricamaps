/** Marque une donnée fictive, créée par `pnpm db:seed`. */
export function DemoTag() {
  return (
    <span
      title="Donnée fictive, pour la démonstration"
      className="inline-block rounded-sm bg-millet-wash px-1.5 align-[0.12em] text-[0.8125rem] leading-5 font-semibold text-foreground"
    >
      Démo
    </span>
  );
}

/** Après un nom : l'espace qui les sépare disparaît au retour à la ligne. */
export function InlineDemoTag() {
  return (
    <>
      <span className="text-xl leading-none"> </span>
      <DemoTag />
    </>
  );
}
