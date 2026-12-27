/** Un classement : le nom, le nombre, et une barre qui les compare. */
export function Ranking({ rows, label }: { rows: { name: string; value: number; text: string; note?: string }[]; label: string }) {
  const most = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <ol aria-label={label} className="grid gap-3">
      {rows.map(({ name, value, text, note }) => (
        <li key={name}>
          <p className="flex items-baseline justify-between gap-3">
            <span className="truncate font-semibold">{name}</span>
            <span className="shrink-0">
              {note && <span className="text-muted-foreground mr-3">{note}</span>}
              <strong className="font-semibold">{text}</strong>
            </span>
          </p>
          <span className="bg-muted mt-1.5 block h-2 overflow-hidden rounded-full" aria-hidden>
            <span className="bg-(--chart) block h-full rounded-full" style={{ width: `${(value / most) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}
