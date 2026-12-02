import type { Migracion } from "../tipos";

export const MIGRACIONES_EMPRESA: readonly Migracion[] = [
  {
    version: 1,
    nombre: "complejo",
    sql: `
      create table complejo (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null unique,
        nombre text not null,
        creado_en timestamptz not null default now()
      );

      alter table complejo enable row level security;
      alter table complejo force row level security;

      create policy aislamiento_empresa on complejo
        using (empresa_id = current_setting('app.empresa_id', true)::uuid)
        with check (empresa_id = current_setting('app.empresa_id', true)::uuid);
    `,
  },
];
