import type { ReactNode } from 'react';

export function PageHead({ title, about, children }: { title: ReactNode; about?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head themed rings">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2.5 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {about && <p className="mt-2 max-w-2xl opacity-85">{about}</p>}
      </div>
      {children}
    </header>
  );
}
