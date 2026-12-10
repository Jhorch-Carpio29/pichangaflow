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
  {
    version: 2,
    nombre: "roles_y_enlaces",
    sql: `
      alter table usuario alter column hash_clave drop not null;
      alter table usuario add column dni text;
      alter table usuario add column celular text;
      alter table usuario add column correo_confirmado boolean not null default false;
      alter table usuario add column acepto_datos_en timestamptz;
      update usuario set correo_confirmado = true where es_admin_global;

      alter table sesion add column ambito text not null default 'admin';
      alter table sesion alter column ambito drop default;
      create index sesion_usuario on sesion (usuario_id);

      create table membresia (
        usuario_id uuid not null references usuario (id) on delete cascade,
        empresa_id uuid not null references empresa (id) on delete cascade,
        rol text not null check (rol in ('admin_empresa', 'cajero', 'garitero')),
        activa boolean not null default true,
        creado_en timestamptz not null default now(),
        primary key (usuario_id, empresa_id)
      );
      create index membresia_empresa on membresia (empresa_id);

      create table token_acceso (
        hash_token text primary key,
        usuario_id uuid not null references usuario (id) on delete cascade,
        tipo text not null check (tipo in ('invitacion', 'confirmacion', 'recuperacion')),
        empresa_id uuid references empresa (id) on delete cascade,
        vence_en timestamptz not null,
        usado_en timestamptz,
        creado_en timestamptz not null default now()
      );
      create index token_acceso_usuario on token_acceso (usuario_id, tipo);
    `,
  },
  {
    version: 3,
    nombre: "marca_y_feriados",
    sql: `
      alter table empresa add column logo_clave text;

      -- Feriados del Perú: iguales para todas las empresas, se cargan una vez al año.
      create table feriado_nacional (
        fecha date primary key,
        nombre text not null,
        cargado_en timestamptz not null default now()
      );
    `,
  },
  {
    version: 4,
    nombre: "cuenta_del_cliente",
    sql: `
      -- Ley 29733: la cuenta eliminada queda anonimizada, no se borra (sus reservas la referencian).
      alter table usuario add column eliminado_en timestamptz;

      -- Cambio de correo: el enlace va al correo nuevo, que se guarda aquí hasta confirmarlo.
      alter table token_acceso add column dato text;
      alter table token_acceso drop constraint token_acceso_tipo_check;
      alter table token_acceso add constraint token_acceso_tipo_check
        check (tipo in ('invitacion', 'confirmacion', 'recuperacion', 'cambio_correo'));

      -- Dónde reservó cada cliente y qué complejos marcó: el historial solo consulta estas empresas.
      create table cliente_empresa (
        usuario_id uuid not null references usuario (id) on delete cascade,
        empresa_id uuid not null references empresa (id) on delete cascade,
        reservo_en timestamptz,
        favorito boolean not null default false,
        favorito_en timestamptz,
        primary key (usuario_id, empresa_id)
      );
    `,
  },
  {
    version: 5,
    nombre: "uso_del_chatbot",
    sql: `
      -- Mensajes del chatbot por día (RF-IA-04, RNF-IA-03): una fila por persona y otra '*' por complejo.
      create table uso_chatbot (
        empresa_id uuid not null references empresa (id) on delete cascade,
        quien text not null,
        fecha date not null,
        mensajes integer not null default 0 check (mensajes >= 0),
        primary key (empresa_id, quien, fecha)
      );
      create index uso_chatbot_fecha on uso_chatbot (fecha);
    `,
  },
  {
    version: 6,
    nombre: "panel_global",
    sql: `
      -- Planes con precio y suscripciones pagadas a mano (RF-AG-08, RF-AG-09).
      alter table plan add column precio_mensual integer not null default 0 check (precio_mensual >= 0);
      update plan set precio_mensual = 9900 where nombre = 'Básico';
      update plan set precio_mensual = 19900 where nombre = 'Profesional';
      alter table empresa add column pagada_hasta date;

      create table pago_suscripcion (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null references empresa (id) on delete cascade,
        monto integer not null check (monto >= 0),
        meses integer not null check (meses between 1 and 12),
        medio text not null,
        nota text,
        desde date not null,
        hasta date not null,
        registrado_por uuid references usuario (id),
        creado_en timestamptz not null default now()
      );
      create index pago_suscripcion_empresa on pago_suscripcion (empresa_id, creado_en desc);

      -- Un solo aviso por vencimiento (RF-AG-09).
      create table aviso_suscripcion (
        empresa_id uuid not null references empresa (id) on delete cascade,
        vence date not null,
        primary key (empresa_id, vence)
      );

      -- Reservas y ventas por empresa y día para el panel global, sin abrir la base de cada empresa (RF-AG-06).
      create table actividad_diaria (
        empresa_id uuid not null references empresa (id) on delete cascade,
        fecha date not null,
        reservas integer not null default 0,
        ventas integer not null default 0,
        primary key (empresa_id, fecha)
      );
      create index actividad_diaria_fecha on actividad_diaria (fecha);

      -- Preguntas frecuentes de la plataforma para el chatbot de todos los complejos (RF-AG-10).
      create table conocimiento_global (
        id uuid primary key default gen_random_uuid(),
        titulo text not null,
        texto text not null,
        creado_en timestamptz not null default now(),
        actualizado_en timestamptz not null default now()
      );

      -- Mensajes del robot del panel global por persona y día.
      create table uso_chatbot_global (
        quien text not null,
        fecha date not null,
        mensajes integer not null default 0 check (mensajes >= 0),
        primary key (quien, fecha)
      );

      create index auditoria_global_accion on auditoria_global (accion, id desc);
    `,
  },
  {
    version: 7,
    nombre: "ficha_del_personal",
    sql: `
      -- Datos opcionales del trabajador en cada complejo (013): celular, nacimiento, sexo y dirección.
      alter table membresia add column ficha jsonb;
    `,
  },
];
