/** Des surfaces à la place du contenu : la page garde sa forme pendant l'attente. */
export default function Loading() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 pt-8 sm:px-6" role="status" aria-label="Chargement">
      <div className="bg-sunk h-8 w-56 animate-pulse rounded-md" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="bg-sunk h-20 animate-pulse rounded-lg" />
      ))}
    </div>
  );
}
