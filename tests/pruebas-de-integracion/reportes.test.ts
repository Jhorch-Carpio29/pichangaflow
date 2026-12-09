import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa, enEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { ReportesPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-reportes";
import { ReservasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-reservas";
import { instantesDe } from "../../apps/api/src/application/casos-de-uso/reportes/reportes";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_rep_${sufijo}`;
const baseEmpresa = `pfprueba_rep_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const CAJERO = crypto.randomUUID();
const OTRO_CAJERO = crypto.randomUUID();
const CLIENTE = crypto.randomUUID();

/** Lunes 4 de marzo de 2030, en hora de Lima. */
const DIA = "2030-03-04";
const lima = (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`;

describe("reportes con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  const reportes = (empresaId = EMPRESA) => new ReportesPostgres(conexiones.base(baseEmpresa), empresaId);
  const ejecutar = (consulta: ReturnType<typeof sql>) => enEmpresa(conexiones.base(baseEmpresa), EMPRESA, (tx) => tx.execute(consulta));
  let uno: string;
  let dos: string;
  let turno: string;
  let producto: string;

  const reserva = async (datos: { cancha: string; inicio: string; fin: string; monto: number; estado: string; origen: string; usuario?: string | null; mostrador?: string | null; nombre?: string }) => {
    const [fila] = (await ejecutar(sql`
      insert into reserva (cancha_id, rango, turnos, monto, estado, cliente_nombre, origen, usuario_id, cliente_mostrador_id, vence_en)
      values (${datos.cancha}, tstzrange(${datos.inicio}::timestamptz, ${datos.fin}::timestamptz), 1, ${datos.monto}, ${datos.estado}, ${datos.nombre ?? "Ana Torres"}, ${datos.origen},
        ${datos.usuario ?? null}, ${datos.mostrador ?? null}, null)
      returning id`)) as unknown as [{ id: string }];
    return fila.id;
  };
  const movimiento = (tipo: string, medio: string, monto: number, creadoEn: string, extra: { reserva?: string; venta?: string; usuario?: string } = {}) =>
    ejecutar(sql`
      insert into movimiento_caja (turno_id, tipo, medio, monto, motivo, reserva_id, venta_id, creado_por, creado_en)
      values (${turno}, ${tipo}, ${medio}, ${monto}, ${tipo === "ingreso" || tipo === "egreso" ? "Sencillo" : null}, ${extra.reserva ?? null}, ${extra.venta ?? null}, ${extra.usuario ?? CAJERO}, ${creadoEn}::timestamptz)`);

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");
    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    await servidor.unsafe(`create database "${baseEmpresa}"`);
    control = abrirConexion(cadenaParaBase(cadenaServidor, baseControl));
    empresa = abrirConexion(cadenaParaBase(cadenaServidor, baseEmpresa));
    await migrarBaseControl(control);
    await control`
      insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
      select ${EMPRESA}, 'Reportes Prueba', '20999999993', ${`reportes-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);
    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    const canchas = new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA);
    uno = (await canchas.crear({ nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, { x: 20, y: 20, giro: 0 })).id;
    dos = (await canchas.crear({ nombre: "Dos", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, { x: 60, y: 20, giro: 0 })).id;
    [{ id: turno }] = (await ejecutar(sql`insert into turno_caja (usuario_id, usuario_nombre, inicial, estado) values (${CAJERO}, 'Carla', 5000, 'abierto') returning id`)) as unknown as [{ id: string }];
    [{ id: producto }] = (await ejecutar(sql`
      insert into producto (nombre, categoria, codigo, precio, costo, stock, stock_minimo, activo) values ('Agua', 'bebidas', '775001', 250, 100, 3, 5, true) returning id`)) as unknown as [{ id: string }];

    // Mostrador: 12:00 a 14:00 en la Uno, S/ 120 en efectivo, cobrada a las 10:00.
    const [{ id: luis }] = (await ejecutar(sql`insert into cliente_mostrador (dni, nombre, celular) values ('45678912', 'Luis Rojas', '987654321') returning id`)) as unknown as [{ id: string }];
    const mostrador = await reserva({ cancha: uno, inicio: lima(DIA, "12:00"), fin: lima(DIA, "14:00"), monto: 12_000, estado: "pagada", origen: "mostrador", mostrador: luis, nombre: "Luis Rojas" });
    await ejecutar(sql`insert into pago (reserva_id, medio, monto, estado, verificado_por, verificado_en) values (${mostrador}, 'efectivo', 12000, 'confirmado', ${CAJERO}, ${lima(DIA, "10:00")}::timestamptz)`);
    await movimiento("reserva", "efectivo", 12_000, lima(DIA, "10:00"), { reserva: mostrador });
    // En línea: 19:00 a 20:00 en la Dos, Yape confirmado a las 23:59 (cuenta el día 4); otra confirmada a las 00:01 (cuenta el día 5).
    const web = await reserva({ cancha: dos, inicio: lima(DIA, "19:00"), fin: lima(DIA, "20:00"), monto: 9_000, estado: "pagada", origen: "web", usuario: CLIENTE });
    await ejecutar(sql`insert into pago (reserva_id, medio, monto, estado, verificado_por, verificado_en) values (${web}, 'yape', 9000, 'confirmado', ${OTRO_CAJERO}, ${lima(DIA, "23:59")}::timestamptz)`);
    const webManana = await reserva({ cancha: dos, inicio: lima("2030-03-05", "19:00"), fin: lima("2030-03-05", "20:00"), monto: 9_000, estado: "pagada", origen: "web", usuario: CLIENTE });
    await ejecutar(sql`insert into pago (reserva_id, medio, monto, estado, verificado_por, verificado_en) values (${webManana}, 'plin', 9000, 'confirmado', ${OTRO_CAJERO}, ${lima("2030-03-05", "00:01")}::timestamptz)`);
    // Un pago rechazado no cuenta; una inasistencia sí ocupa.
    const rechazada = await reserva({ cancha: uno, inicio: lima(DIA, "16:00"), fin: lima(DIA, "17:00"), monto: 6_000, estado: "cancelada", origen: "web", usuario: CLIENTE });
    await ejecutar(sql`insert into pago (reserva_id, medio, monto, estado, verificado_por, verificado_en) values (${rechazada}, 'yape', 6000, 'rechazado', ${CAJERO}, ${lima(DIA, "15:00")}::timestamptz)`);
    await reserva({ cancha: uno, inicio: lima(DIA, "18:00"), fin: lima(DIA, "19:00"), monto: 6_000, estado: "no_se_presento", origen: "web", usuario: CLIENTE });
    // Tienda: una venta de S/ 10 y otra de S/ 5 anulada.
    for (const [total, estado] of [[1_000, "cobrada"], [500, "anulada"]] as const) {
      const venta = crypto.randomUUID();
      await ejecutar(sql`insert into venta (id, turno_id, total, medio, estado, creada_por, creada_en) values (${venta}, ${turno}, ${total}, 'efectivo', ${estado}, ${CAJERO}, ${lima(DIA, "11:00")}::timestamptz)`);
      await ejecutar(sql`insert into venta_linea (venta_id, producto_id, nombre, cantidad, precio) values (${venta}, ${producto}, 'Agua', ${total / 250}, 250)`);
      await movimiento("venta", "efectivo", total, lima(DIA, "11:00"), { venta });
      if (estado === "anulada") await movimiento("anulacion", "efectivo", -total, lima(DIA, "11:30"), { venta });
    }
    // Ajustes manuales del turno: no son ingresos del negocio.
    await movimiento("ingreso", "efectivo", 5_000, lima(DIA, "09:00"));
    await movimiento("egreso", "efectivo", -1_000, lima(DIA, "21:00"));
    // Devolución hecha el día 5.
    await movimiento("devolucion", "yape", -2_000, lima("2030-03-05", "10:00"));
    // Auditoría.
    for (const [usuario, accion] of [[CAJERO, "pago.rechazar"], [OTRO_CAJERO, "pago.confirmar"], [CAJERO, "venta.anular"]] as const) {
      await ejecutar(sql`insert into auditoria (usuario_id, accion, despues) values (${usuario}, ${accion}, ${JSON.stringify({ motivo: "prueba" })}::jsonb)`);
    }
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("los ingresos cuentan caja y pagos en línea por día de Lima, sin ajustes manuales, anulaciones ni rechazados", async () => {
    const montos = await reportes().montosPorDia(instantesDe(DIA, "2030-03-05"), {});
    const de = (fecha: string, origen: string) => montos.filter((monto) => monto.fecha === fecha && monto.origen === origen).reduce((suma, monto) => suma + monto.monto, 0);

    expect(de(DIA, "reservas")).toBe(12_000 + 9_000);
    expect(de(DIA, "tienda")).toBe(1_000);
    expect(de("2030-03-05", "reservas")).toBe(9_000);
    expect(de("2030-03-05", "devoluciones")).toBe(-2_000);
    expect(montos.reduce((suma, monto) => suma + monto.monto, 0)).toBe(29_000);
  });

  it("lo que pasa por caja cuadra con los movimientos del turno, sin contar los ajustes manuales", async () => {
    const montos = await reportes().montosPorDia(instantesDe(DIA, "2030-03-05"), { medio: "efectivo" });
    const [{ caja }] = (await ejecutar(sql`select sum(monto)::int as caja from movimiento_caja where tipo not in ('ingreso', 'egreso') and medio = 'efectivo'`)) as unknown as [{ caja: number }];
    expect(montos.reduce((suma, monto) => suma + monto.monto, 0)).toBe(caja);
  });

  it("filtra por medio, persona y cancha", async () => {
    const rango = instantesDe(DIA, "2030-03-05");
    const total = async (filtros: Parameters<ReportesPostgres["montosPorDia"]>[1]) => (await reportes().montosPorDia(rango, filtros)).reduce((suma, monto) => suma + monto.monto, 0);
    expect(await total({ medio: "yape" })).toBe(9_000 - 2_000);
    expect(await total({ usuarioId: OTRO_CAJERO })).toBe(18_000);
    expect(await total({ canchaId: uno })).toBe(12_000);
  });

  it("las horas reservadas por franja y por cancha cuentan las inasistencias y no los cancelados", async () => {
    const franjas = await reportes().horasPorFranja(instantesDe(DIA, DIA));
    const lunes = (hora: number) => franjas.find((franja) => franja.diaSemana === 1 && franja.hora === hora)?.horas ?? 0;
    expect([lunes(12), lunes(13), lunes(16), lunes(18), lunes(19)]).toEqual([1, 1, 0, 1, 1]);

    const ranking = await reportes().rankingCanchas(instantesDe(DIA, "2030-03-05"));
    expect(ranking.map(({ nombre, horas, monto }) => [nombre, horas, monto])).toEqual([
      ["Uno", 3, 18_000],
      ["Dos", 2, 18_000],
    ]);
  });

  it("los productos más vendidos no cuentan las ventas anuladas; el dashboard ve stock bajo, pagos y turnos", async () => {
    expect(await reportes().rankingProductos(instantesDe(DIA, DIA), {})).toEqual([{ id: producto, nombre: "Agua", unidades: 4, monto: 1_000 }]);
    const pendientes = await reportes().pendientes(DIA, "2030-03-11");
    expect(pendientes.stockBajo).toEqual([{ id: producto, nombre: "Agua", stock: 3, minimo: 5 }]);
    expect(pendientes.turnosAbiertos.map(({ usuarioNombre }) => usuarioNombre)).toEqual(["Carla"]);
  });

  it("los clientes frecuentes suman reservas, gasto e inasistencias, y se buscan por nombre", async () => {
    const pagina = await reportes().clientes({ orden: "inasistencias", pagina: 1 }, 50);
    expect(pagina.filas).toEqual([
      expect.objectContaining({ clave: CLIENTE, nombre: "Ana Torres", reservas: 3, gasto: 24_000, inasistencias: 1 }),
      expect.objectContaining({ nombre: "Luis Rojas", dni: "45678912", celular: "987654321", reservas: 1, gasto: 12_000, inasistencias: 0 }),
    ]);
    expect((await reportes().clientes({ buscar: "4567", orden: "gasto", pagina: 1 }, 50)).filas.map(({ nombre }) => nombre)).toEqual(["Luis Rojas"]);
    expect((await reportes().clientes({ buscar: "torr", orden: "gasto", pagina: 1 }, 50)).total).toBe(1);
    expect((await reportes().clientes({ buscar: "nadie", orden: "gasto", pagina: 1 }, 50)).total).toBe(0);
  });

  it("la auditoría filtra por persona y categoría, de lo más reciente a lo más antiguo", async () => {
    const delCajero = await reportes().auditoria({ usuarioId: CAJERO, limite: 10 });
    expect(delCajero.map(({ accion }) => accion)).toEqual(["venta.anular", "pago.rechazar"]);
    expect((await reportes().auditoria({ prefijos: ["pago."], limite: 10 })).map(({ accion }) => accion)).toEqual(["pago.confirmar", "pago.rechazar"]);
    const [ultimo] = await reportes().auditoria({ limite: 1 });
    expect(await reportes().auditoria({ antesDe: ultimo?.id, limite: 10 })).toHaveLength(2);
  });

  it("la RLS no deja ver nada de otra empresa", async () => {
    const otra = reportes(OTRA);
    expect(await otra.montosPorDia(instantesDe(DIA, "2030-03-05"), {})).toEqual([]);
    expect((await otra.clientes({ orden: "gasto", pagina: 1 }, 50)).total).toBe(0);
    expect(await otra.auditoria({ limite: 10 })).toEqual([]);
    expect((await otra.pendientes(DIA, DIA)).stockBajo).toEqual([]);
  });

  it("un año con 20 000 reservas y 50 000 ventas se resume en menos de 1 s (SC-003)", async () => {
    await ejecutar(sql`
      insert into reserva (cancha_id, rango, turnos, monto, estado, cliente_nombre, origen, usuario_id)
      select case when i % 2 = 0 then ${uno}::uuid else ${dos}::uuid end,
        tstzrange('2031-01-01T08:00:00-05:00'::timestamptz + (i / 2) * interval '1 hour', '2031-01-01T09:00:00-05:00'::timestamptz + (i / 2) * interval '1 hour'),
        1, 6000, 'pagada', 'Cliente ' || (i % 500), 'web', gen_random_uuid()
      from generate_series(1, 20000) i`);
    await ejecutar(sql`
      with ventas as (
        insert into venta (id, turno_id, total, medio, estado, creada_por, creada_en)
        select gen_random_uuid(), ${turno}::uuid, 250, 'efectivo', 'cobrada', ${CAJERO}::uuid, '2031-01-01T10:00:00-05:00'::timestamptz + i * interval '10 minutes'
        from generate_series(1, 50000) i returning id, creada_en
      ), lineas as (insert into venta_linea (venta_id, producto_id, nombre, cantidad, precio) select id, ${producto}::uuid, 'Agua', 1, 250 from ventas)
      insert into movimiento_caja (turno_id, tipo, medio, monto, venta_id, creado_por, creado_en) select ${turno}::uuid, 'venta', 'efectivo', 250, id, ${CAJERO}::uuid, creada_en from ventas`);
    await ejecutar(sql`analyze`);

    const rango = instantesDe("2031-01-01", "2032-01-01");
    const repositorio = reportes();
    await repositorio.montosPorDia(rango, {}); // conexión ya abierta
    const tiempos: number[] = [];
    for (const consulta of [() => repositorio.montosPorDia(rango, {}), () => repositorio.horasPorFranja(rango), () => repositorio.rankingCanchas(rango), () => repositorio.rankingProductos(rango, {})]) {
      const inicio = performance.now();
      await consulta();
      tiempos.push(performance.now() - inicio);
    }
    expect(Math.max(...tiempos)).toBeLessThan(1_000);
  }, 120_000);

  it("rechazar un pago y cancelar una reserva quedan en la auditoría, en la misma transacción (T020)", async () => {
    const reservas = new ReservasPostgres(conexiones.base(baseEmpresa), EMPRESA);
    const porVerificar = await reserva({ cancha: dos, inicio: lima("2030-04-01", "10:00"), fin: lima("2030-04-01", "11:00"), monto: 6_000, estado: "por_verificar", origen: "web", usuario: CLIENTE });
    await ejecutar(sql`insert into pago (reserva_id, medio, monto, estado) values (${porVerificar}, 'yape', 6000, 'por_verificar')`);
    const pagada = await reserva({ cancha: dos, inicio: lima("2030-04-02", "10:00"), fin: lima("2030-04-02", "11:00"), monto: 6_000, estado: "pagada", origen: "web", usuario: CLIENTE });

    await reservas.decidir(porVerificar, { estado: "cancelada", usuarioId: OTRO_CAJERO, motivo: "El monto no coincide" });
    await reservas.cancelar(pagada, { usuarioId: CAJERO, motivo: "Lluvia", devolucion: 6_000 });

    const registros = await reportes().auditoria({ prefijos: ["pago.rechazar", "reserva.cancelar"], limite: 10 });
    const deEstaPrueba = registros.filter(({ despues }) => [pagada, porVerificar].includes((despues as { reservaId?: string }).reservaId ?? ""));
    expect(deEstaPrueba.map(({ accion, usuarioId, despues }) => [accion, usuarioId, (despues as { reservaId: string }).reservaId])).toEqual([
      ["reserva.cancelar", CAJERO, pagada],
      ["pago.rechazar", OTRO_CAJERO, porVerificar],
    ]);
  });
});
