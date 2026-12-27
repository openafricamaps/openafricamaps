import type { ReactNode } from 'react';

export const Page = ({ title, lead, tools, children }: { title: string; lead?: ReactNode; tools?: ReactNode; children: ReactNode }) => (
  <main id="contenu" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-8 pb-16 outline-none sm:px-6">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-[60ch]">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {lead && <p className="text-soft mt-1">{lead}</p>}
      </div>
      {tools}
    </header>
    {children}
  </main>
);

/** Rien à montrer : pourquoi, et quoi faire. */
export const Empty = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="border-line rounded-lg border border-dashed px-6 py-14 text-center">
    <p className="text-lg font-bold">{title}</p>
    <p className="text-soft mx-auto mt-1 max-w-[48ch]">{children}</p>
  </div>
);
