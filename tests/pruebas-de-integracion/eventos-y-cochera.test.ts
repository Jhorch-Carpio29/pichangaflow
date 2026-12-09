import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NuevoEventoGuardado } from "../../apps/api/src/application/puertos/eventos";
import { rangoDelEvento } from "../../apps/api/src/domain/eventos/eventos";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa, enEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { CocheraPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-cochera";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { EntradasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-entradas";
import { EventosPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-eventos";
import { ReservasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-reservas";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_eventos_${sufijo}`;
const baseEmpresa = `pfprueba_eventos_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const ADMIN = crypto.randomUUID();
const CLIENTE = crypto.randomUUID();
const CAJERO = crypto.randomUUID();

describe("eventos y cochera con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  const eventos = () => new EventosPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const reservas = () => new ReservasPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const entradas = () => new EntradasPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const cochera = () => new CocheraPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const enLaEmpresa = <R>(empresaId: string, trabajo: Parameters<typeof enEmpresa<R>>[2]) => enEmpresa(conexiones.base(baseEmpresa), empresaId, trabajo);
  let uno: string;
  let dos: string;

  /** Un campeonato de dos días; con `aprobar`, nace aprobado y aparta sus días. */
  const campeonato = (primerDia: string, ultimoDia: string, canchaIds: string[], aprobar: boolean): NuevoEventoGuardado => ({
    tipo: "campeonato",
    cliente: { usuarioId: CLIENTE, clienteMostradorId: null, nombre: "Ana Torres", correo: "ana@ejemplo.pe" },
    contacto: { nombre: "Ana Torres", celular: "987111222" },
    primerDia,
    ultimoDia,
    complejoCompleto: false,
    canchas: canchaIds.map((id) => ({ id, tarifaDia: 40_000 })),
    asistentes: 80,
    aforo: null,
    comentario: null,
    totalCalculado: 80_000,
    total: 80_000,
    motivoAjuste: null,
    creadoPor: ADMIN,
    aprobacion: aprobar ? { usuarioId: ADMIN, adelanto: 40_000, venceEn: new Date(Date.now() + 3 * 86_400_000), canchaIds, ...rangoDelEvento(primerDia, ultimoDia) } : undefined,
  });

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
      select ${EMPRESA}, 'Eventos Prueba', '20999999994', ${`eventos-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);
    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    const canchas = new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA);
    uno = (await canchas.crear({ nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, { x: 20, y: 20, giro: 0 })).id;
    dos = (await canchas.crear({ nombre: "Dos", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, { x: 60, y: 20, giro: 0 })).id;
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("las tarifas por día se guardan con auditoría", async () => {
    expect(await eventos().fijarTarifaCancha(uno, 40_000, ADMIN)).toBe(true);
    expect(await eventos().fijarTarifaCancha(crypto.randomUUID(), 40_000, ADMIN)).toBe(false);
    await eventos().fijarTarifaComplejo(100_000, ADMIN);

    expect((await eventos().canchasConTarifa()).map(({ nombre, tarifaDia }) => [nombre, tarifaDia])).toEqual([["Dos", null], ["Uno", 40_000]]);
    expect(await eventos().tarifaComplejo()).toBe(100_000);
    const acciones = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select accion from auditoria where accion like '%tarifa%' order by id`));
    expect((acciones as unknown as { accion: string }[]).map(({ accion }) => accion)).toEqual(["cancha.tarifa_dia", "politica.tarifa_complejo_dia"]);
  });

  it("una solicitud no aparta días; un evento registrado sí, con una reserva por cancha", async () => {
    const solicitado = await eventos().crear(campeonato("2030-03-09", "2030-03-10", [uno], false));
    expect(solicitado).toMatchObject({ estado: "solicitado", adelanto: null, canchas: [{ nombre: "Uno", tarifaDia: 40_000 }] });

    const registrado = await eventos().crear(campeonato("2030-03-16", "2030-03-17", [uno, dos], true));
    expect(registrado).toMatchObject({ estado: "aprobado", adelanto: 40_000 });
    const apartadas = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select count(*)::int as n from reserva where evento_id = ${registrado.id} and origen = 'evento' and estado = 'pagada'`));
    expect((apartadas as unknown as { n: number }[])[0]?.n).toBe(2);

    // Los días apartados ya no se pueden separar.
    const { inicio } = rangoDelEvento("2030-03-16", "2030-03-16");
    await expect(
      reservas().separar({ canchaId: uno, inicio: new Date(inicio.getTime() + 19 * 3_600_000), fin: new Date(inicio.getTime() + 20 * 3_600_000), turnos: 1, monto: 9_000, venceEn: new Date(Date.now() + 300_000), cliente: { usuarioId: CLIENTE, nombre: "Beto", correo: "beto@ejemplo.pe", celular: null } }),
    ).rejects.toMatchObject({ codigo: "turno_ocupado" });
  });

  it("los choques muestran reservas, eventos, días cerrados y bloqueos", async () => {
    const { inicio, fin } = rangoDelEvento("2030-03-16", "2030-03-17");
    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into dia_especial (fecha, tipo, motivo) values ('2030-03-17', 'cierre_propio', 'Mantenimiento general')`));
    const choques = await eventos().choques({ canchaIds: [uno], inicio, fin, primerDia: "2030-03-16", ultimoDia: "2030-03-17" });
    expect(choques.map(({ tipo, detalle }) => [tipo, detalle])).toEqual([
      ["evento", "Evento de Ana Torres"],
      ["cierre", "Mantenimiento general"],
    ]);
  });

  it("10 registros a la vez de los mismos días: solo uno aparta (SC-002)", async () => {
    const intentos = await Promise.allSettled(Array.from({ length: 10 }, () => eventos().crear(campeonato("2030-04-06", "2030-04-06", [uno, dos], true))));
    expect(intentos.filter((intento) => intento.status === "fulfilled")).toHaveLength(1);
    const fallas = intentos.filter((intento): intento is PromiseRejectedResult => intento.status === "rejected");
    expect(new Set(fallas.map(({ reason }) => (reason as { codigo?: string }).codigo))).toEqual(new Set(["turno_ocupado"]));
    const eventosGuardados = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select count(*)::int as n from evento where primer_dia = '2030-04-06'`));
    expect((eventosGuardados as unknown as { n: number }[])[0]?.n).toBe(1);
    // Contra una base remota van en fila por cancha: ~2 s cada uno.
  }, 120_000);

  it("10 aprobaciones a la vez de solicitudes del mismo espacio y día: solo una aparta (SC-002)", async () => {
    const solicitudes = await Promise.all(Array.from({ length: 10 }, () => eventos().crear(campeonato("2030-05-04", "2030-05-04", [uno], false))));
    const aprobacion = { usuarioId: ADMIN, adelanto: 40_000, venceEn: new Date(Date.now() + 3 * 86_400_000), canchaIds: [uno], ...rangoDelEvento("2030-05-04", "2030-05-04") };

    const intentos = await Promise.allSettled(solicitudes.map(({ id }) => eventos().aprobar(id, aprobacion)));
    expect(intentos.filter((intento) => intento.status === "fulfilled")).toHaveLength(1);
    const fallas = intentos.filter((intento): intento is PromiseRejectedResult => intento.status === "rejected");
    expect(new Set(fallas.map(({ reason }) => (reason as { codigo?: string }).codigo))).toEqual(new Set(["turno_ocupado"]));

    const estados = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select estado, count(*)::int as n from evento where primer_dia = '2030-05-04' group by estado order by estado`));
    expect(estados as unknown as { estado: string; n: number }[]).toEqual([
      { estado: "aprobado", n: 1 },
      { estado: "solicitado", n: 9 },
    ]);
    // El mapa ve esos días como "evento".
    const { inicio, fin } = rangoDelEvento("2030-05-04", "2030-05-04");
    expect((await reservas().activasEntre(inicio, fin)).map(({ estado }) => estado)).toEqual(["evento"]);
    // Contra una base remota cada aprobación tarda ~2 s: van en fila por cancha.
  }, 120_000);

  it("aprobar dos veces el mismo evento a la vez aparta una sola vez; rechazar deja el motivo y no se repite", async () => {
    const pedido = await eventos().crear(campeonato("2030-05-11", "2030-05-11", [dos], false));
    const aprobacion = { usuarioId: ADMIN, adelanto: 40_000, venceEn: new Date(Date.now() + 3 * 86_400_000), canchaIds: [dos], ...rangoDelEvento("2030-05-11", "2030-05-11") };
    const intentos = await Promise.allSettled([eventos().aprobar(pedido.id, aprobacion), eventos().aprobar(pedido.id, aprobacion)]);
    expect(intentos.map((intento) => (intento.status === "fulfilled" ? "ok" : (intento.reason as { codigo?: string }).codigo)).sort()).toEqual(["ok", "transicion_invalida"]);
    expect(await eventos().aprobar(crypto.randomUUID(), aprobacion)).toBeNull();

    const otro = await eventos().crear(campeonato("2030-05-18", "2030-05-18", [dos], false));
    expect(await eventos().rechazar(otro.id, { motivo: "Torneo interno", usuarioId: ADMIN })).toMatchObject({ estado: "rechazado", motivo: "Torneo interno" });
    await expect(eventos().rechazar(otro.id, { motivo: "Otra vez", usuarioId: ADMIN })).rejects.toMatchObject({ codigo: "transicion_invalida" });
    const acciones = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select accion from auditoria where accion in ('evento.aprobar', 'evento.rechazar') order by id`));
    expect((acciones as unknown as { accion: string }[]).map(({ accion }) => accion)).toEqual(["evento.aprobar", "evento.aprobar", "evento.rechazar"]);
  });

  it("dos cobros a la vez que juntos pasarían el saldo: solo uno entra; repetir un cobro no cobra dos veces", async () => {
    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into turno_caja (usuario_id, usuario_nombre, inicial) values (${CAJERO}, 'Caja', 0)`));
    const aprobado = await eventos().crear(campeonato("2030-06-01", "2030-06-02", [uno], true));
    const cobro = (monto: number, id: string = crypto.randomUUID()) => eventos().pagar(aprobado.id, { id, monto, medio: "yape", recibido: null, numeroOperacion: "000123", creadoPor: CAJERO });

    const intentos = await Promise.allSettled([cobro(50_000), cobro(50_000)]);
    expect(intentos.map((intento) => (intento.status === "fulfilled" ? "ok" : (intento.reason as { codigo?: string }).codigo)).sort()).toEqual(["accion_no_permitida", "ok"]);
    expect(await eventos().buscar(aprobado.id)).toMatchObject({ estado: "confirmado", pagado: 50_000, venceEn: null });

    const id = crypto.randomUUID();
    const repetidos = await Promise.all([cobro(10_000, id), cobro(10_000, id)]);
    expect(repetidos.map((resultado) => resultado?.nuevo).sort()).toEqual([false, true]);
    expect((await eventos().pagos(aprobado.id)).map(({ monto }) => monto)).toEqual([50_000, 10_000]);
    const movimientos = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select tipo, monto from movimiento_caja where evento_id = ${aprobado.id} order by creado_en`));
    expect(movimientos as unknown as { tipo: string; monto: number }[]).toEqual([
      { tipo: "evento", monto: 50_000 },
      { tipo: "evento", monto: 10_000 },
    ]);
    await expect(eventos().pagar(aprobado.id, { id: crypto.randomUUID(), monto: 1, medio: "yape", recibido: null, numeroOperacion: null, creadoPor: ADMIN })).rejects.toMatchObject({ codigo: "sin_turno_caja" });
  });

  it("el adelanto vencido cancela, libera los días y deja por devolver lo pagado; cancelar y finalizar", async () => {
    const vencido = await eventos().crear({ ...campeonato("2030-06-08", "2030-06-08", [dos], true), aprobacion: { usuarioId: ADMIN, adelanto: 40_000, venceEn: new Date(Date.now() - 1000), canchaIds: [dos], ...rangoDelEvento("2030-06-08", "2030-06-08") } });
    await eventos().pagar(vencido.id, { id: crypto.randomUUID(), monto: 10_000, medio: "plin", recibido: null, numeroOperacion: "000124", creadoPor: CAJERO });

    expect((await eventos().vencer()).map(({ id, estado }) => [id, estado])).toEqual([[vencido.id, "cancelado"]]);
    const { inicio, fin } = rangoDelEvento("2030-06-08", "2030-06-08");
    expect(await reservas().activasEntre(inicio, fin)).toEqual([]);
    const pendientes = (await reservas().devoluciones("pendiente")).filter(({ eventoId }) => eventoId === vencido.id);
    expect(pendientes.map(({ monto, reservaId, reserva }) => ({ monto, reservaId, clienteNombre: reserva.clienteNombre, inicio: reserva.inicio }))).toEqual([{ monto: 10_000, reservaId: null, clienteNombre: "Ana Torres", inicio }]);
    const hecha = await reservas().marcarDevolucionHecha(pendientes[0]!.id, { usuarioId: CAJERO, medio: "efectivo", numeroOperacion: null });
    expect(hecha).toMatchObject({ estado: "hecha", eventoId: vencido.id });

    const otro = await eventos().crear(campeonato("2030-06-15", "2030-06-15", [dos], true));
    const cancelado = await eventos().cancelar(otro.id, { motivo: "Lluvias", usuarioId: ADMIN, devolucion: (evento) => evento.pagado });
    expect(cancelado).toMatchObject({ evento: { estado: "cancelado", motivo: "Lluvias" }, devolucion: 0 });
    await expect(eventos().cancelar(otro.id, { motivo: "Otra", usuarioId: ADMIN, devolucion: () => 0 })).rejects.toMatchObject({ codigo: "transicion_invalida" });

    // El confirmado de junio ya pasó para el 2030-07-01.
    expect((await eventos().finalizar("2030-07-01")).map(({ estado }) => estado)).toContain("finalizado");
  });

  it("ajustar el total exige no bajar de lo pagado y queda auditado", async () => {
    const [evento] = await eventos().listar({ estado: "solicitado" });
    const ajustado = await eventos().ajustarTotal(evento?.id as string, { total: 70_000, motivo: "Cliente frecuente", usuarioId: ADMIN });
    expect(ajustado).toMatchObject({ total: 70_000, totalCalculado: 80_000, motivoAjuste: "Cliente frecuente" });
    expect(await eventos().ajustarTotal(crypto.randomUUID(), { total: 1, motivo: "Nada", usuarioId: ADMIN })).toBeNull();
  });

  it("entradas: solo en conciertos confirmados, códigos únicos, dos generaciones a la vez no pasan el aforo; anular y contar", async () => {
    const concierto = await eventos().crear({ ...campeonato("2030-08-03", "2030-08-03", [uno], true), tipo: "concierto", aforo: 300 });
    const generar = (tipos: { nombre: string; cantidad: number }[], id: string = crypto.randomUUID()) => entradas().generar(concierto.id, { id, tipos, usuarioId: ADMIN });

    await expect(generar([{ nombre: "General", cantidad: 1 }])).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await eventos().pagar(concierto.id, { id: crypto.randomUUID(), monto: 40_000, medio: "yape", recibido: null, numeroOperacion: "000125", creadoPor: CAJERO });
    expect(await entradas().generar(crypto.randomUUID(), { id: crypto.randomUUID(), tipos: [{ nombre: "General", cantidad: 1 }], usuarioId: ADMIN })).toBeNull();

    const intentos = await Promise.allSettled([generar([{ nombre: "General", cantidad: 200 }]), generar([{ nombre: "General", cantidad: 200 }])]);
    expect(intentos.map((intento) => (intento.status === "fulfilled" ? "ok" : (intento.reason as { codigo?: string }).codigo)).sort()).toEqual(["accion_no_permitida", "ok"]);
    const id = crypto.randomUUID();
    const repetidos = await Promise.all([generar([{ nombre: "VIP", cantidad: 50 }], id), generar([{ nombre: "VIP", cantidad: 50 }], id)]);
    expect(repetidos.map((resultado) => resultado?.nuevo).sort()).toEqual([false, true]);

    const lista = await entradas().listar(concierto.id);
    expect(lista).toHaveLength(250);
    expect(new Set(lista.map(({ codigo }) => codigo)).size).toBe(250);
    const anulada = await entradas().anular(lista[0]!.id, { motivo: "Se perdió", usuarioId: ADMIN });
    expect(anulada).toMatchObject({ estado: "anulada", motivoAnulacion: "Se perdió", tipo: "General", eventoId: concierto.id });
    await expect(entradas().anular(lista[0]!.id, { motivo: "Otra vez", usuarioId: ADMIN })).rejects.toMatchObject({ codigo: "transicion_invalida" });
    expect(await entradas().anular(crypto.randomUUID(), { motivo: "Nada", usuarioId: ADMIN })).toBeNull();
    expect(await entradas().conteo(concierto.id)).toEqual([
      { nombre: "General", cantidad: 200, usadas: 0, anuladas: 1 },
      { nombre: "VIP", cantidad: 50, usadas: 0, anuladas: 0 },
    ]);
    const auditadas = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select accion from auditoria where accion in ('entradas.generar', 'entrada.anular') order by id`));
    expect((auditadas as unknown as { accion: string }[]).map(({ accion }) => accion)).toEqual(["entradas.generar", "entradas.generar", "entrada.anular"]);
  }, 120_000);

  it("20 validaciones a la vez de la misma entrada: solo una entra (SC-003); cada intento queda registrado con su motivo", async () => {
    const [concierto] = (await eventos().listar({ estado: "confirmado" })).filter(({ tipo }) => tipo === "concierto");
    const lista = await entradas().listar(concierto!.id);
    const vip = lista.find(({ tipo, estado }) => tipo === "VIP" && estado === "valida")!;
    const GARITERO = crypto.randomUUID();
    const validar = (codigo: string, hoy = "2030-08-03", eventoEnPuerta: string | null = concierto!.id) => entradas().validar(codigo, { gariteroId: GARITERO, hoy, eventoEnPuerta });

    const intentos = await Promise.all(Array.from({ length: 20 }, () => validar(vip.codigo)));
    expect(intentos.filter(({ resultado }) => resultado === "valida")).toHaveLength(1);
    expect(intentos.filter(({ resultado }) => resultado === "usada")).toHaveLength(19);
    expect(intentos.every(({ entrada }) => entrada?.tipo === "VIP" && entrada.concierto.primerDia === "2030-08-03")).toBe(true);
    const usada = intentos.find(({ resultado }) => resultado === "usada")!;
    expect(usada.entrada?.usadaEn).toBeInstanceOf(Date);

    const general = lista.find(({ tipo, estado }) => tipo === "General" && estado === "valida")!;
    expect((await validar(general.codigo, "2030-08-02")).resultado).toBe("otra_fecha");
    expect((await validar(general.codigo, "2030-08-03", crypto.randomUUID())).resultado).toBe("otro_evento");
    expect((await validar(lista[0]!.codigo)).resultado).toBe("anulada");
    expect(await validar("0000000000000000")).toEqual({ resultado: "no_existe", entrada: null });
    expect((await entradas().conteo(concierto!.id)).find(({ nombre }) => nombre === "VIP")).toMatchObject({ usadas: 1 });

    const registros = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select resultado, count(*)::int as n from registro_ingreso where garitero_id = ${GARITERO} group by resultado order by resultado`));
    expect(registros as unknown as { resultado: string; n: number }[]).toEqual([
      { resultado: "anulada", n: 1 },
      { resultado: "no_existe", n: 1 },
      { resultado: "otra_fecha", n: 1 },
      { resultado: "otro_evento", n: 1 },
      { resultado: "usada", n: 19 },
      { resultado: "valida", n: 1 },
    ]);
  }, 120_000);

  it("con la cochera casi llena, 6 ingresos a la vez: entran justo los que caben; la salida cobra una vez en el turno", async () => {
    const PUERTA = crypto.randomUUID();
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
    const entrar = (placa: string, id: string = crypto.randomUUID()) => cochera().ingresar({ id, placa, tipo: "auto", reservaId: null, usuarioId: PUERTA, hoy });
    await expect(entrar("AAA111")).rejects.toThrow("no está activa");
    await cochera().configurar({ espacios: 3, tarifaHora: 300, horasGratis: 2, activa: true }, ADMIN);
    const primera = await entrar("AAA111");

    const intentos = await Promise.allSettled(["BBB222", "CCC333", "DDD444", "EEE555", "FFF666", "GGG777"].map((placa) => entrar(placa)));
    expect(intentos.filter((intento) => intento.status === "fulfilled")).toHaveLength(2);
    const fallas = intentos.filter((intento): intento is PromiseRejectedResult => intento.status === "rejected");
    expect(new Set(fallas.map(({ reason }) => (reason as Error).message))).toEqual(new Set(["La cochera está llena."]));
    expect(await cochera().adentro()).toHaveLength(3);
    await expect(cochera().configurar({ espacios: 2, tarifaHora: 300, horasGratis: 2, activa: true }, ADMIN)).rejects.toThrow("no puedes dejar menos espacios");

    // La misma placa no entra dos veces, y repetir el mismo ingreso no ocupa otro espacio.
    await cochera().configurar({ espacios: 10, tarifaHora: 300, horasGratis: 2, activa: true }, ADMIN);
    const repetida = await Promise.allSettled([entrar("HHH888"), entrar("HHH888")]);
    expect(repetida.map((intento) => (intento.status === "fulfilled" ? "ok" : (intento.reason as Error).message)).sort()).toEqual(["Esa placa ya está adentro.", "ok"]);
    expect(await entrar("AAA111", primera.estadia.id)).toMatchObject({ nueva: false });

    // Sin turno no cobra; con turno, el cobro entra una sola vez aunque se repita la salida.
    const cobrar = () => ({ minutos: 130, monto: 900 });
    const salida = { usuarioId: PUERTA, ahora: new Date(), medio: "efectivo" as const, numeroOperacion: null, cobrar };
    await expect(cochera().salir(primera.estadia.id, salida)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into turno_caja (usuario_id, usuario_nombre, inicial) values (${PUERTA}, 'Puerta', 0)`));
    const salidas = await Promise.all([cochera().salir(primera.estadia.id, salida), cochera().salir(primera.estadia.id, salida)]);
    expect(salidas.map((resultado) => resultado?.nueva).sort()).toEqual([false, true]);
    expect(salidas[0]?.estadia).toMatchObject({ minutos: 130, monto: 900, medio: "efectivo" });
    const cobros = await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select monto from movimiento_caja where tipo = 'cochera' and estadia_id = ${primera.estadia.id}`));
    expect(cobros as unknown as { monto: number }[]).toEqual([{ monto: 900 }]);
    expect(await cochera().adentro()).toHaveLength(3);
  }, 120_000);

  it("la RLS esconde los eventos, entradas y cochera de otra empresa", async () => {
    const tablas = ["evento", "evento_cancha", "pago_evento", "tipo_entrada", "entrada", "registro_ingreso", "cochera", "estadia_cochera"];
    for (const tabla of tablas) {
      const filas = await enLaEmpresa(OTRA, (tx) => tx.execute(sql`select count(*)::int as n from ${sql.identifier(tabla)}`));
      expect([tabla, (filas as unknown as { n: number }[])[0]?.n]).toEqual([tabla, 0]);
    }
    expect((await eventos().listar({})).length).toBeGreaterThan(0);
  });

  it("la caja acepta los cobros de eventos y cochera, con su signo", async () => {
    const turno = crypto.randomUUID();
    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into turno_caja (id, usuario_id, usuario_nombre, inicial) values (${turno}, ${ADMIN}, 'Admin', 0)`));
    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into movimiento_caja (turno_id, tipo, medio, monto, creado_por) values (${turno}, 'evento', 'yape', 40000, ${ADMIN}), (${turno}, 'cochera', 'efectivo', 900, ${ADMIN})`));
    await expect(enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into movimiento_caja (turno_id, tipo, medio, monto, creado_por) values (${turno}, 'cochera', 'efectivo', -900, ${ADMIN})`))).rejects.toThrow();
  });
});
