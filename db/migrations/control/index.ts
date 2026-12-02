import type { Migracion } from "../tipos";

export const MIGRACIONES_CONTROL: readonly Migracion[] = [
  {
    version: 1,
    nombre: "acceso_y_empresas",
    sql: `
      create table usuario (
        id uuid primary key default gen_random_uuid(),
        correo text not null unique,
        hash_clave text not null,
        nombre text not null,
        es_admin_global boolean not null default false,
        creado_en timestamptz not null default now()
      );

      create table sesion (
        hash_token text primary key,
        usuario_id uuid not null references usuario (id) on delete cascade,
        vence_en timestamptz not null,
        creado_en timestamptz not null default now()
      );

      create table intento_ingreso (
        id bigint generated always as identity primary key,
        correo text not null,
        ip text not null,
        creado_en timestamptz not null default now()
      );
      create index intento_ingreso_correo on intento_ingreso (correo, creado_en);
      create index intento_ingreso_ip on intento_ingreso (ip, creado_en);

      create table plan (
        id uuid primary key default gen_random_uuid(),
        nombre text not null unique,
        max_canchas integer not null,
        max_personal integer not null
      );

      insert into plan (nombre, max_canchas, max_personal) values
        ('Básico', 3, 5),
        ('Profesional', 10, 20);

      create table empresa (
        id uuid primary key default gen_random_uuid(),
        nombre text not null,
        ruc text not null unique,
        subdominio text not null unique,
        estado text not null check (estado in ('preparando', 'activa', 'suspendida', 'con_error')),
        plan_id uuid not null references plan (id),
        nombre_base text not null unique,
        color_marca text,
        creado_en timestamptz not null default now()
      );

      create table version_migracion (
        empresa_id uuid not null references empresa (id),
        version integer not null,
        aplicada_en timestamptz not null default now(),
        primary key (empresa_id, version)
      );

      create table auditoria_global (
        id bigint generated always as identity primary key,
        usuario_id uuid references usuario (id),
        accion text not null,
        antes jsonb,
        despues jsonb,
        ip text,
        creado_en timestamptz not null default now()
      );

      create function impedir_cambios_auditoria() returns trigger language plpgsql as $$
      begin
        raise exception 'La auditoría es de solo inserción';
      end;
      $$;

      create trigger auditoria_solo_insercion
        before update or delete on auditoria_global
        for each row execute function impedir_cambios_auditoria();
    `,
  },
];
