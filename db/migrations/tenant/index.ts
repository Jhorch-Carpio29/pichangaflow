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
  {
    version: 2,
    nombre: "configuracion_del_complejo",
    sql: `
      -- La empresa de cada fila sale de la conexión, así nadie puede escribir en otra.
      create function empresa_de_la_conexion() returns uuid language sql stable as $$
        select current_setting('app.empresa_id', true)::uuid
      $$;

      alter table complejo
        add column descripcion text,
        add column direccion text,
        add column latitud numeric(9, 6),
        add column longitud numeric(9, 6),
        add column telefono text,
        add column whatsapp text,
        add column horario_atencion text,
        add column servicios text[] not null default '{}',
        add column duracion_turno integer not null default 60 check (duracion_turno in (60, 90));

      create table foto_complejo (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        clave text not null,
        orden integer not null
      );

      create table cancha (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        nombre text not null,
        deporte text not null,
        superficie text not null,
        techada boolean not null default false,
        capacidad integer not null check (capacidad between 2 and 60),
        estado text not null default 'activa' check (estado in ('activa', 'mantenimiento', 'inactiva')),
        plano_x numeric(5, 2) not null default 10 check (plano_x between 0 and 100),
        plano_y numeric(5, 2) not null default 10 check (plano_y between 0 and 100),
        plano_giro integer not null default 0 check (plano_giro in (0, 90, 180, 270)),
        precio_feriado integer check (precio_feriado > 0),
        creado_en timestamptz not null default now()
      );
      create unique index cancha_nombre_unico on cancha (empresa_id, lower(nombre));

      create table foto_cancha (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        cancha_id uuid not null references cancha (id) on delete cascade,
        clave text not null,
        orden integer not null
      );

      create table horario_operacion (
        empresa_id uuid not null default empresa_de_la_conexion(),
        dia_semana integer not null check (dia_semana between 1 and 7),
        abre boolean not null default true,
        apertura time not null,
        cierre time not null,
        primary key (empresa_id, dia_semana)
      );

      create table tarifa (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        cancha_id uuid not null references cancha (id) on delete cascade,
        dias integer[] not null check (cardinality(dias) > 0 and dias <@ array[1, 2, 3, 4, 5, 6, 7]),
        desde time not null,
        hasta time not null,
        precio integer not null check (precio > 0)
      );
      create index tarifa_cancha on tarifa (cancha_id);

      create table dia_especial (
        empresa_id uuid not null default empresa_de_la_conexion(),
        fecha date not null,
        tipo text not null check (tipo in ('feriado_cerrado', 'cierre_propio')),
        motivo text,
        primary key (empresa_id, fecha)
      );

      create table bloqueo (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        cancha_id uuid references cancha (id) on delete cascade,
        rango tstzrange not null check (not isempty(rango)),
        motivo text not null,
        creado_por uuid not null,
        creado_en timestamptz not null default now()
      );
      create index bloqueo_rango on bloqueo using gist (rango);

      create table politica (
        empresa_id uuid primary key default empresa_de_la_conexion(),
        separacion_min integer not null default 5 check (separacion_min between 2 and 30),
        aviso_pago_min integer not null default 30 check (aviso_pago_min between 5 and 240),
        anticipacion_min_horas integer not null default 0 check (anticipacion_min_horas between 0 and 72),
        anticipacion_max_dias integer not null default 30 check (anticipacion_max_dias between 1 and 180),
        cancelacion_horas integer not null default 24 check (cancelacion_horas between 0 and 168),
        adelanto_evento_pct integer not null default 50 check (adelanto_evento_pct between 0 and 100),
        plazo_adelanto_dias integer not null default 3 check (plazo_adelanto_dias between 1 and 30)
      );

      create table medio_pago (
        empresa_id uuid not null default empresa_de_la_conexion(),
        tipo text not null check (tipo in ('yape', 'plin', 'culqi')),
        qr_clave text,
        numero text,
        titular text,
        activo boolean not null default false,
        primary key (empresa_id, tipo)
      );

      create table auditoria (
        id bigint generated always as identity primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        usuario_id uuid not null,
        accion text not null,
        antes jsonb,
        despues jsonb,
        creado_en timestamptz not null default now()
      );

      create function impedir_cambios_auditoria() returns trigger language plpgsql as $$
      begin
        raise exception 'La auditoría es de solo inserción';
      end;
      $$;

      create trigger auditoria_solo_insercion
        before update or delete on auditoria
        for each row execute function impedir_cambios_auditoria();

      -- Misma barrera en cada tabla nueva: solo se ven y escriben filas de la empresa de la conexión.
      do $$
      declare
        tabla text;
      begin
        foreach tabla in array array['foto_complejo', 'cancha', 'foto_cancha', 'horario_operacion', 'tarifa', 'dia_especial', 'bloqueo', 'politica', 'medio_pago', 'auditoria']
        loop
          execute format('alter table %I enable row level security', tabla);
          execute format('alter table %I force row level security', tabla);
          execute format(
            'create policy aislamiento_empresa on %I using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion())',
            tabla
          );
        end loop;
      end;
      $$;

      -- El dueño de la base en Neon se salta la RLS (BYPASSRLS). Por eso el back trabaja con
      -- este rol, que no puede saltarla: así la RLS de verdad separa a las empresas.
      do $$
      begin
        if not exists (select 1 from pg_roles where rolname = 'pf_empresa') then
          create role pf_empresa nologin;
        end if;
      -- El rol es de todo el servidor: si otra base lo creó en el mismo instante, ya está.
      exception when duplicate_object or unique_violation then null;
      end;
      $$;

      grant pf_empresa to current_user;
      grant usage on schema public to pf_empresa;
      grant select, insert, update, delete on all tables in schema public to pf_empresa;
      grant usage on all sequences in schema public to pf_empresa;
      revoke all on migracion_aplicada from pf_empresa;
      alter default privileges in schema public grant select, insert, update, delete on tables to pf_empresa;
      alter default privileges in schema public grant usage on sequences to pf_empresa;
    `,
  },
  {
    version: 3,
    nombre: "reservas_y_pagos",
    sql: `
      -- Permite combinar "misma cancha" (=) con "rangos que se cruzan" (&&) en un solo EXCLUDE.
      create extension if not exists btree_gist;

      create table reserva (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        cancha_id uuid not null references cancha (id),
        rango tstzrange not null check (not isempty(rango)),
        turnos integer not null check (turnos between 1 and 4),
        monto integer not null check (monto >= 0),
        estado text not null check (estado in ('separada', 'por_verificar', 'pagada', 'vencida', 'cancelada')),
        vence_en timestamptz,
        usuario_id uuid not null,
        cliente_nombre text not null,
        cliente_correo text not null,
        cliente_celular text,
        motivo text,
        reprogramada_desde tstzrange,
        diferencia_por_cobrar integer not null default 0 check (diferencia_por_cobrar >= 0),
        origen text not null default 'web' check (origen in ('web', 'mostrador', 'evento')),
        creada_en timestamptz not null default now(),
        -- Principio V: nunca dos reservas activas que se crucen en la misma cancha.
        constraint reserva_sin_cruces exclude using gist (cancha_id with =, rango with &&)
          where (estado in ('separada', 'por_verificar', 'pagada'))
      );
      create index reserva_usuario on reserva (usuario_id);
      create index reserva_estado on reserva (estado, vence_en);

      create table pago (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        reserva_id uuid not null references reserva (id),
        medio text not null check (medio in ('yape', 'plin', 'efectivo', 'culqi')),
        monto integer not null check (monto >= 0),
        captura_clave text,
        numero_operacion text,
        estado text not null check (estado in ('por_verificar', 'confirmado', 'rechazado')),
        verificado_por uuid,
        verificado_en timestamptz,
        creado_en timestamptz not null default now()
      );
      create index pago_reserva on pago (reserva_id);

      create table devolucion (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        reserva_id uuid not null references reserva (id),
        monto integer not null check (monto > 0),
        estado text not null default 'pendiente' check (estado in ('pendiente', 'hecha')),
        motivo text,
        creada_en timestamptz not null default now()
      );

      create table reserva_historial (
        id bigint generated always as identity primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        reserva_id uuid not null references reserva (id),
        de text,
        a text not null,
        usuario_id uuid,
        motivo text,
        creado_en timestamptz not null default now()
      );

      create trigger historial_solo_insercion
        before update or delete on reserva_historial
        for each row execute function impedir_cambios_auditoria();

      do $$
      declare
        tabla text;
      begin
        foreach tabla in array array['reserva', 'pago', 'devolucion', 'reserva_historial']
        loop
          execute format('alter table %I enable row level security', tabla);
          execute format('alter table %I force row level security', tabla);
          execute format(
            'create policy aislamiento_empresa on %I using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion())',
            tabla
          );
        end loop;
      end;
      $$;

      grant select, insert, update, delete on reserva, pago, devolucion, reserva_historial to pf_empresa;
      grant usage on all sequences in schema public to pf_empresa;
    `,
  },
  {
    version: 4,
    nombre: "caja_y_tienda",
    sql: `
      -- Clientes que reservan o compran en caja sin cuenta en línea.
      create table cliente_mostrador (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        dni text not null check (dni ~ '^[0-9]{8}$'),
        nombre text not null check (length(nombre) between 2 and 120),
        celular text not null check (celular ~ '^9[0-9]{8}$'),
        correo text,
        creado_en timestamptz not null default now(),
        unique (empresa_id, dni)
      );

      -- La reserva puede ser de un cliente en línea o de mostrador; nueva: "no se presentó".
      alter table reserva alter column usuario_id drop not null;
      alter table reserva alter column cliente_correo drop not null;
      alter table reserva add column cliente_mostrador_id uuid references cliente_mostrador (id);
      alter table reserva add column cobrada_por uuid;
      alter table reserva add constraint reserva_con_cliente check (usuario_id is not null or cliente_mostrador_id is not null);
      alter table reserva drop constraint reserva_estado_check;
      alter table reserva add constraint reserva_estado_check
        check (estado in ('separada', 'por_verificar', 'pagada', 'vencida', 'cancelada', 'no_se_presento'));

      create table turno_caja (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        usuario_id uuid not null,
        usuario_nombre text not null,
        inicial integer not null check (inicial >= 0),
        estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
        abierto_en timestamptz not null default now(),
        cerrado_en timestamptz,
        esperado_efectivo integer,
        esperado_yape integer,
        esperado_plin integer,
        contado_efectivo integer check (contado_efectivo >= 0),
        contado_yape integer check (contado_yape >= 0),
        contado_plin integer check (contado_plin >= 0),
        check ((estado = 'abierto') = (cerrado_en is null))
      );
      -- Principio V: una persona tiene como máximo un turno abierto.
      create unique index turno_caja_uno_abierto on turno_caja (empresa_id, usuario_id) where estado = 'abierto';

      -- Un turno cerrado ya no cambia.
      create function impedir_cambios_turno_cerrado() returns trigger language plpgsql as $$
      begin
        if old.estado = 'cerrado' then
          raise exception 'Un turno de caja cerrado no se modifica';
        end if;
        return new;
      end;
      $$;
      create trigger turno_cerrado_inmutable
        before update or delete on turno_caja
        for each row execute function impedir_cambios_turno_cerrado();

      alter table devolucion add column medio text check (medio in ('efectivo', 'yape', 'plin'));
      alter table devolucion add column hecha_por uuid;
      alter table devolucion add column hecha_en timestamptz;
      alter table devolucion add column turno_id uuid references turno_caja (id);

      create table producto (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        nombre text not null check (length(nombre) between 2 and 80),
        categoria text not null check (categoria in ('bebidas', 'snacks', 'golosinas', 'cervezas', 'otros')),
        codigo text not null check (codigo ~ '^[A-Za-z0-9-]{3,32}$'),
        precio integer not null check (precio >= 0),
        costo integer not null check (costo >= 0),
        foto_clave text,
        stock integer not null default 0 check (stock >= 0),
        stock_minimo integer not null default 0 check (stock_minimo >= 0),
        activo boolean not null default true,
        creado_en timestamptz not null default now(),
        unique (empresa_id, codigo)
      );

      create table venta (
        id uuid primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        turno_id uuid not null references turno_caja (id),
        total integer not null check (total >= 0),
        medio text not null check (medio in ('efectivo', 'yape', 'plin')),
        recibido integer check (recibido >= 0),
        numero_operacion text,
        estado text not null default 'cobrada' check (estado in ('cobrada', 'anulada')),
        motivo_anulacion text,
        anulada_por uuid,
        anulada_en timestamptz,
        creada_por uuid not null,
        creada_en timestamptz not null default now()
      );
      create index venta_turno on venta (turno_id);

      create table venta_linea (
        venta_id uuid not null references venta (id),
        empresa_id uuid not null default empresa_de_la_conexion(),
        producto_id uuid not null references producto (id),
        nombre text not null,
        cantidad integer not null check (cantidad > 0),
        precio integer not null check (precio >= 0),
        primary key (venta_id, producto_id)
      );

      -- Todo lo que mueve dinero en un turno, con signo: + entra, − sale. Lo esperado es su suma.
      create table movimiento_caja (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        turno_id uuid not null references turno_caja (id),
        tipo text not null check (tipo in ('reserva', 'diferencia', 'venta', 'ingreso', 'egreso', 'devolucion', 'anulacion')),
        medio text not null check (medio in ('efectivo', 'yape', 'plin')),
        monto integer not null check (monto <> 0),
        motivo text,
        reserva_id uuid references reserva (id),
        venta_id uuid references venta (id),
        devolucion_id uuid references devolucion (id),
        numero_operacion text,
        creado_por uuid not null,
        creado_en timestamptz not null default now(),
        check ((tipo in ('ingreso', 'reserva', 'diferencia', 'venta')) = (monto > 0)),
        check (tipo not in ('ingreso', 'egreso') or (medio = 'efectivo' and motivo is not null))
      );
      create index movimiento_caja_turno on movimiento_caja (turno_id);

      create table movimiento_inventario (
        id bigint generated always as identity primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        producto_id uuid not null references producto (id),
        tipo text not null check (tipo in ('inicial', 'entrada', 'ajuste', 'venta', 'anulacion')),
        cantidad integer not null check (cantidad <> 0),
        stock_despues integer not null check (stock_despues >= 0),
        motivo text,
        venta_id uuid references venta (id),
        usuario_id uuid not null,
        creado_en timestamptz not null default now()
      );
      create index movimiento_inventario_producto on movimiento_inventario (producto_id, creado_en desc);

      create sequence comprobante_numero;
      create table comprobante (
        numero bigint primary key default nextval('comprobante_numero'),
        empresa_id uuid not null default empresa_de_la_conexion(),
        venta_id uuid unique references venta (id),
        reserva_id uuid unique references reserva (id),
        documento_tipo text check (documento_tipo in ('dni', 'ruc')),
        documento_numero text,
        cliente_nombre text,
        detalle jsonb not null,
        total integer not null check (total >= 0),
        medio text not null check (medio in ('efectivo', 'yape', 'plin')),
        emitido_por uuid not null,
        emitido_en timestamptz not null default now(),
        check ((venta_id is null) <> (reserva_id is null)),
        check ((documento_tipo is null) = (documento_numero is null))
      );

      -- Movimientos de dinero y de stock: solo inserción (principio V).
      create trigger movimiento_caja_solo_insercion
        before update or delete on movimiento_caja
        for each row execute function impedir_cambios_auditoria();
      create trigger movimiento_inventario_solo_insercion
        before update or delete on movimiento_inventario
        for each row execute function impedir_cambios_auditoria();

      do $$
      declare
        tabla text;
      begin
        foreach tabla in array array[
          'cliente_mostrador', 'turno_caja', 'producto', 'venta', 'venta_linea',
          'movimiento_caja', 'movimiento_inventario', 'comprobante'
        ]
        loop
          execute format('alter table %I enable row level security', tabla);
          execute format('alter table %I force row level security', tabla);
          execute format(
            'create policy aislamiento_empresa on %I using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion())',
            tabla
          );
        end loop;
      end;
      $$;

      grant select, insert, update, delete on
        cliente_mostrador, turno_caja, producto, venta, venta_linea, movimiento_caja, movimiento_inventario, comprobante
        to pf_empresa;
      grant usage on all sequences in schema public to pf_empresa;
    `,
  },
  {
    version: 5,
    nombre: "eventos_y_cochera",
    sql: `
      -- Tarifas por día: de cada cancha y del complejo completo. Nula = no se alquila así.
      alter table cancha add column tarifa_dia integer check (tarifa_dia > 0);
      alter table politica add column tarifa_complejo_dia integer check (tarifa_complejo_dia > 0);

      create table evento (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        tipo text not null check (tipo in ('campeonato', 'concierto', 'corporativo', 'celebracion', 'otro')),
        usuario_id uuid,
        cliente_mostrador_id uuid references cliente_mostrador (id),
        cliente_nombre text not null,
        cliente_correo text,
        contacto_nombre text not null check (length(contacto_nombre) between 2 and 120),
        contacto_celular text not null check (contacto_celular ~ '^9[0-9]{8}$'),
        primer_dia date not null,
        ultimo_dia date not null,
        complejo_completo boolean not null default false,
        asistentes integer not null check (asistentes between 1 and 100000),
        aforo integer check (aforo between 1 and 100000),
        comentario text,
        total_calculado integer not null check (total_calculado >= 0),
        total integer not null check (total >= 0),
        motivo_ajuste text,
        adelanto integer check (adelanto >= 0),
        pagado integer not null default 0 check (pagado >= 0),
        estado text not null check (estado in ('solicitado', 'aprobado', 'confirmado', 'finalizado', 'rechazado', 'cancelado')),
        motivo text,
        vence_en timestamptz,
        aprobado_por uuid,
        aprobado_en timestamptz,
        creado_por uuid not null,
        creado_en timestamptz not null default now(),
        check (ultimo_dia >= primer_dia),
        check (usuario_id is not null or cliente_mostrador_id is not null),
        check ((tipo = 'concierto') = (aforo is not null)),
        check (pagado <= total),
        check (total = total_calculado or motivo_ajuste is not null)
      );
      create index evento_estado on evento (estado, vence_en);
      create index evento_usuario on evento (usuario_id);
      create index evento_dias on evento (primer_dia, ultimo_dia);

      create table evento_cancha (
        evento_id uuid not null references evento (id),
        empresa_id uuid not null default empresa_de_la_conexion(),
        cancha_id uuid not null references cancha (id),
        tarifa_dia integer not null check (tarifa_dia > 0),
        primary key (evento_id, cancha_id)
      );

      -- Los días de un evento aprobado se apartan con reservas de origen "evento": el EXCLUDE de la 006 los protege.
      alter table reserva add column evento_id uuid references evento (id);
      alter table reserva drop constraint reserva_con_cliente;
      alter table reserva add constraint reserva_con_cliente
        check (usuario_id is not null or cliente_mostrador_id is not null or evento_id is not null);
      create index reserva_evento on reserva (evento_id);

      create table pago_evento (
        id uuid primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        evento_id uuid not null references evento (id),
        turno_id uuid not null references turno_caja (id),
        medio text not null check (medio in ('efectivo', 'yape', 'plin')),
        monto integer not null check (monto > 0),
        recibido integer check (recibido >= 0),
        numero_operacion text,
        creado_por uuid not null,
        creado_en timestamptz not null default now()
      );
      create index pago_evento_evento on pago_evento (evento_id);

      -- La devolución puede ser de una reserva o de un evento.
      alter table devolucion alter column reserva_id drop not null;
      alter table devolucion add column evento_id uuid references evento (id);
      alter table devolucion add constraint devolucion_de_algo check ((reserva_id is null) <> (evento_id is null));

      create table tipo_entrada (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        evento_id uuid not null references evento (id),
        nombre text not null check (length(nombre) between 2 and 40),
        cantidad integer not null check (cantidad > 0),
        unique (evento_id, nombre)
      );

      create table entrada (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        tipo_entrada_id uuid not null references tipo_entrada (id),
        evento_id uuid not null references evento (id),
        codigo text not null check (codigo ~ '^[0-9A-HJKMNP-TV-Z]{16}$'),
        estado text not null default 'valida' check (estado in ('valida', 'usada', 'anulada')),
        usada_por uuid,
        usada_en timestamptz,
        motivo_anulacion text,
        anulada_por uuid,
        anulada_en timestamptz,
        unique (empresa_id, codigo),
        check ((estado = 'usada') = (usada_en is not null)),
        check ((estado = 'anulada') = (anulada_en is not null))
      );
      create index entrada_evento on entrada (evento_id, estado);

      create table registro_ingreso (
        id bigint generated always as identity primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        entrada_id uuid references entrada (id),
        codigo text not null,
        resultado text not null check (resultado in ('valida', 'no_existe', 'otro_evento', 'otra_fecha', 'usada', 'anulada')),
        garitero_id uuid not null,
        creado_en timestamptz not null default now()
      );

      create table cochera (
        empresa_id uuid primary key default empresa_de_la_conexion(),
        espacios integer not null default 0 check (espacios between 0 and 2000),
        tarifa_hora integer not null default 0 check (tarifa_hora >= 0),
        horas_gratis integer not null default 0 check (horas_gratis between 0 and 24),
        activa boolean not null default false
      );

      create table estadia_cochera (
        id uuid primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        placa text not null check (placa ~ '^[A-Z0-9]{5,8}$'),
        tipo text not null check (tipo in ('auto', 'moto', 'otro')),
        reserva_id uuid references reserva (id),
        ingreso timestamptz not null default now(),
        ingreso_por uuid not null,
        salida timestamptz,
        salida_por uuid,
        minutos integer check (minutos >= 0),
        monto integer check (monto >= 0),
        medio text check (medio in ('efectivo', 'yape', 'plin')),
        turno_id uuid references turno_caja (id),
        check ((salida is null) = (monto is null))
      );
      -- Una placa no puede estar dos veces adentro.
      create unique index estadia_una_abierta on estadia_cochera (empresa_id, placa) where salida is null;

      -- La caja cobra también eventos y cochera.
      alter table movimiento_caja add column evento_id uuid references evento (id);
      alter table movimiento_caja add column estadia_id uuid references estadia_cochera (id);
      alter table movimiento_caja drop constraint movimiento_caja_tipo_check;
      alter table movimiento_caja drop constraint movimiento_caja_check;
      alter table movimiento_caja add constraint movimiento_caja_tipo_check
        check (tipo in ('reserva', 'diferencia', 'venta', 'evento', 'cochera', 'ingreso', 'egreso', 'devolucion', 'anulacion'));
      alter table movimiento_caja add constraint movimiento_caja_signo
        check ((tipo in ('ingreso', 'reserva', 'diferencia', 'venta', 'evento', 'cochera')) = (monto > 0));

      alter table comprobante add column pago_evento_id uuid unique references pago_evento (id);
      alter table comprobante drop constraint comprobante_check;
      alter table comprobante add constraint comprobante_de_un_cobro
        check (num_nonnulls(venta_id, reserva_id, pago_evento_id) = 1);

      create trigger pago_evento_solo_insercion
        before update or delete on pago_evento
        for each row execute function impedir_cambios_auditoria();
      create trigger registro_ingreso_solo_insercion
        before update or delete on registro_ingreso
        for each row execute function impedir_cambios_auditoria();

      do $$
      declare
        tabla text;
      begin
        foreach tabla in array array[
          'evento', 'evento_cancha', 'pago_evento', 'tipo_entrada', 'entrada', 'registro_ingreso', 'cochera', 'estadia_cochera'
        ]
        loop
          execute format('alter table %I enable row level security', tabla);
          execute format('alter table %I force row level security', tabla);
          execute format(
            'create policy aislamiento_empresa on %I using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion())',
            tabla
          );
        end loop;
      end;
      $$;

      grant select, insert, update, delete on
        evento, evento_cancha, pago_evento, tipo_entrada, entrada, registro_ingreso, cochera, estadia_cochera
        to pf_empresa;
      grant usage on all sequences in schema public to pf_empresa;
    `,
  },
  {
    version: 6,
    nombre: "eventos_sin_tarifa_por_dia",
    sql: `
      -- Un evento puede pedirse aunque la cancha aún no tenga tarifa por día: el total queda por definir.
      alter table evento_cancha alter column tarifa_dia drop not null;
      alter table evento_cancha drop constraint if exists evento_cancha_tarifa_dia_check;
      alter table evento_cancha add constraint evento_cancha_tarifa_dia_check check (tarifa_dia is null or tarifa_dia > 0);
    `,
  },
  {
    version: 7,
    nombre: "indices_de_reportes",
    sql: `
      -- Los reportes leen por fecha: sin estos índices, un año de datos recorre tablas enteras.
      create index if not exists movimiento_caja_fecha on movimiento_caja (creado_en);
      create index if not exists pago_confirmado_fecha on pago (verificado_en) where estado = 'confirmado';
      create index if not exists venta_fecha on venta (creada_en);
      create index if not exists auditoria_fecha on auditoria (creado_en desc, id desc);
      create index if not exists auditoria_usuario_fecha on auditoria (usuario_id, creado_en desc, id desc);
      create index if not exists reserva_cliente_mostrador on reserva (cliente_mostrador_id);
      create index if not exists reserva_inicio on reserva (lower(rango));
    `,
  },
  {
    version: 8,
    nombre: "avisos",
    sql: `
      -- Campana (RF-NOT-03): cada aviso va a una persona o a un rol; la lectura es de cada persona.
      create table aviso (
        id bigint primary key generated always as identity,
        empresa_id uuid not null default empresa_de_la_conexion(),
        para_usuario uuid,
        para_rol text check (para_rol in ('caja', 'admin')),
        tipo text not null,
        texto text not null,
        enlace text not null,
        creado_en timestamptz not null default now(),
        check (num_nonnulls(para_usuario, para_rol) = 1)
      );
      create index aviso_usuario on aviso (para_usuario, creado_en desc, id desc) where para_usuario is not null;
      create index aviso_rol on aviso (para_rol, creado_en desc, id desc) where para_rol is not null;
      create index aviso_fecha on aviso (creado_en);

      create table aviso_lectura (
        aviso_id bigint not null references aviso (id) on delete cascade,
        usuario_id uuid not null,
        empresa_id uuid not null default empresa_de_la_conexion(),
        leido_en timestamptz not null default now(),
        primary key (aviso_id, usuario_id)
      );

      create table aviso_marca (
        usuario_id uuid primary key,
        empresa_id uuid not null default empresa_de_la_conexion(),
        leido_hasta timestamptz not null
      );

      -- Recordatorio 2 h antes (RF-NOT-07): guarda para qué inicio ya se avisó.
      alter table reserva add column recordatorio_para timestamptz;
      create index reserva_por_recordar on reserva (lower(rango)) where estado = 'pagada';
      -- Historial del cliente: sus reservas de la más nueva a la más vieja.
      create index reserva_usuario_inicio on reserva (usuario_id, lower(rango) desc, id desc) where usuario_id is not null;

      do $$
      declare
        tabla text;
      begin
        foreach tabla in array array['aviso', 'aviso_lectura', 'aviso_marca']
        loop
          execute format('alter table %I enable row level security', tabla);
          execute format('alter table %I force row level security', tabla);
          execute format(
            'create policy aislamiento_empresa on %I using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion())',
            tabla
          );
        end loop;
      end;
      $$;

      grant select, insert, update, delete on aviso, aviso_lectura, aviso_marca to pf_empresa;
      grant usage on all sequences in schema public to pf_empresa;
    `,
  },
  {
    version: 9,
    nombre: "conocimiento_del_chatbot",
    sql: `
      -- Base de conocimiento del chatbot (RF-CFG-12): fichas cortas que el admin escribe.
      create table conocimiento (
        id uuid primary key default gen_random_uuid(),
        empresa_id uuid not null default empresa_de_la_conexion(),
        titulo text not null check (char_length(titulo) between 1 and 100),
        texto text not null check (char_length(texto) between 1 and 1500),
        creado_en timestamptz not null default now(),
        actualizado_en timestamptz not null default now()
      );

      alter table conocimiento enable row level security;
      alter table conocimiento force row level security;
      create policy aislamiento_empresa on conocimiento
        using (empresa_id = empresa_de_la_conexion()) with check (empresa_id = empresa_de_la_conexion());

      grant select, insert, update, delete on conocimiento to pf_empresa;
    `,
  },
];
