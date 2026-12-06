import type { ReactNode } from 'react';

/** A titled block of setting rows. On a wide screen the title sits in a column to the rows' left. */
export default function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="settings-group" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    <div className="settings-rows">{children}</div>
  </section>;
}
