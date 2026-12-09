import { describe, expect, it } from "vitest";
import { listarAuditoria } from "../../../apps/api/src/application/casos-de-uso/reportes/auditoria";
import { listarClientes, verHoy, verIngresos, verOcupacion, verRankings } from "../../../apps/api/src/application/casos-de-uso/reportes/reportes";
import { abrirTurno } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { registrarClienteMostrador, reservarEnMostrador } from "../../../apps/api/src/application/casos-de-uso/caja/mostrador";
import { AHORA, preparar } from "./escenario-reservas";

const HOY = "2030-01-06";
const FILTROS = { desde: "2030-01-01", hasta: "2030-01-14", agrupar: "semana" as const };

async function conReportes() {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  return { ...base, adminCtx: admin, datos: base.reportesDe(base.empresa).datos };
}

describe("dashboard del día (US1)", () => {
  it("una reserva de 2 h hoy deja la cancha Uno al 13 %; suma ingresos por origen y medio con la devolución restada (prueba independiente de la US1)", async () => {
    const { deps, adminCtx, cajero, como, cancha, datos } = await conReportes();
    const caja = como(cajero, "cajero");
    await abrirTurno(5_000, caja, deps, AHORA);
    const luis = await registrarClienteMostrador({ dni: "45678912", nombre: "Luis Rojas", celular: "987654321", correo: null }, caja, deps);
    await reservarEnMostrador({ id: crypto.randomUUID(), canchaId: cancha.id, inicio: `${HOY}T12:00:00-05:00`, turnos: 2, clienteId: luis.id, medio: "efectivo", recibido: 12_000 }, caja, deps, AHORA);
    datos.montos.push(
      { fecha: HOY, origen: "reservas", medio: "efectivo", monto: 12_000 },
      { fecha: HOY, origen: "tienda", medio: "yape", monto: 1_000 },
      { fecha: HOY, origen: "devoluciones", medio: "efectivo", monto: -2_000 },
    );
    datos.pendientes.pagosPorVerificar = 2;

    const resumen = await verHoy(adminCtx, deps, AHORA);

    expect(resumen.fecha).toBe(HOY);
    expect(resumen.canchas).toEqual([{ id: cancha.id, nombre: "Uno", horasAbiertas: 15, horasReservadas: 2, porcentaje: 13, cerrada: false }]);
    expect(resumen.ingresos).toEqual({ reservas: 12_000, tienda: 1_000, eventos: 0, cochera: 0, devoluciones: -2_000, total: 11_000, porMedio: { efectivo: 10_000, yape: 1_000, plin: 0, culqi: 0 } });
    expect(resumen.pagosPorVerificar).toBe(2);
    expect(datos.pedidos).toContainEqual({ metodo: "pendientes", filtros: { hoy: HOY, enUnaSemana: "2030-01-13" } });
  });

  it("un día que no se atiende deja la cancha cerrada, sin dividir entre cero", async () => {
    const { deps, adminCtx, horarioDe, empresa } = await conReportes();
    const horario = await horarioDe(empresa).repositorio.obtenerHorario();
    await horarioDe(empresa).repositorio.guardarHorario({ ...horario, dias: horario.dias.map((dia) => (dia.dia === 7 ? { ...dia, abre: false } : dia)) });

    const [cancha] = (await verHoy(adminCtx, deps, AHORA)).canchas;
    expect(cancha).toMatchObject({ horasAbiertas: 0, porcentaje: 0, cerrada: true });
  });

  it("solo el admin lo ve", async () => {
    const { deps, como, cajero, ana } = await conReportes();
    for (const contexto of [como(cajero, "cajero"), como(cajero, "garitero"), como(ana)]) {
      await expect(verHoy(contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "sin_permiso" });
    }
  });
});

describe("reportes (US2)", () => {
  it("agrupa por semana con las semanas vacías en cero y la suma de los periodos es el total", async () => {
    const { deps, adminCtx, datos } = await conReportes();
    datos.montos.push(
      { fecha: "2030-01-02", origen: "reservas", medio: "yape", monto: 6_000 },
      { fecha: "2030-01-03", origen: "tienda", medio: "efectivo", monto: 500 },
      { fecha: "2030-01-12", origen: "eventos", medio: "plin", monto: 40_000 },
      { fecha: "2030-01-20", origen: "cochera", medio: "efectivo", monto: 900 },
    );

    const reporte = await verIngresos({ ...FILTROS, hasta: "2030-01-21" }, adminCtx, deps);

    expect(reporte.periodos.map(({ inicio, total }) => [inicio, total])).toEqual([
      ["2029-12-31", 6_500],
      ["2030-01-07", 40_000],
      ["2030-01-14", 900],
      ["2030-01-21", 0],
    ]);
    expect(reporte.total.total).toBe(reporte.periodos.reduce((suma, periodo) => suma + periodo.total, 0));
    expect(reporte.porMedio).toEqual({ efectivo: 1_400, yape: 6_000, plin: 40_000, culqi: 0 });
  });

  it("los filtros llegan a la consulta y un rango inválido se rechaza", async () => {
    const { deps, adminCtx, datos } = await conReportes();
    datos.montos.push({ fecha: "2030-01-02", origen: "reservas", medio: "yape", monto: 6_000 }, { fecha: "2030-01-02", origen: "tienda", medio: "efectivo", monto: 500 });

    const reporte = await verIngresos({ ...FILTROS, medio: "yape" }, adminCtx, deps);
    expect(reporte.total.total).toBe(6_000);
    await expect(verIngresos({ ...FILTROS, desde: "2030-02-01" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
    await expect(verIngresos({ ...FILTROS, desde: "2028-01-01" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });

  it("el mapa de calor cruza las horas abiertas del horario con las reservadas", async () => {
    const { deps, adminCtx, datos } = await conReportes();
    // Del lunes 7 al domingo 13: cada día abre de 08:00 a 23:00, una hora por día y franja.
    datos.franjas.push({ diaSemana: 1, hora: 19, horas: 1 }, { diaSemana: 6, hora: 20, horas: 0.5 });

    const ocupacion = await verOcupacion({ ...FILTROS, desde: "2030-01-07", hasta: "2030-01-13" }, adminCtx, deps);

    expect(ocupacion.celdas).toHaveLength(7 * 15);
    expect(ocupacion.celdas.find(({ diaSemana, hora }) => diaSemana === 1 && hora === 19)).toEqual({ diaSemana: 1, hora: 19, horasAbiertas: 1, horasReservadas: 1, porcentaje: 100 });
    expect(ocupacion.celdas.find(({ diaSemana, hora }) => diaSemana === 6 && hora === 20)?.porcentaje).toBe(50);
    expect(ocupacion.celdas.find(({ diaSemana, hora }) => diaSemana === 3 && hora === 8)?.porcentaje).toBe(0);
    expect(ocupacion.porcentaje).toBe(1);
  });

  it("los rankings redondean las horas y pasan los filtros", async () => {
    const { deps, adminCtx, datos, cancha } = await conReportes();
    datos.canchas.push({ id: cancha.id, nombre: "Uno", horas: 12.345, monto: 60_000 });
    datos.productos.push({ id: crypto.randomUUID(), nombre: "Agua", unidades: 30, monto: 7_500 });

    const rankings = await verRankings({ ...FILTROS, medio: "efectivo" }, adminCtx, deps);
    expect(rankings.canchas[0]?.horas).toBe(12.3);
    expect(rankings.productos[0]?.unidades).toBe(30);
    expect(datos.pedidos).toContainEqual({ metodo: "rankingProductos", filtros: expect.objectContaining({ medio: "efectivo" }) });
  });
});

describe("clientes y auditoría (US3, US4)", () => {
  it("los clientes se piden por páginas de 50 con su orden y búsqueda", async () => {
    const { deps, adminCtx, datos, como, cajero } = await conReportes();
    await listarClientes({ buscar: "ana", orden: "inasistencias", pagina: 2 }, adminCtx, deps);
    expect(datos.pedidos).toContainEqual({ metodo: "clientes", filtros: { buscar: "ana", orden: "inasistencias", pagina: 2, tamano: 50 } });
    await expect(listarClientes({ orden: "gasto", pagina: 1 }, como(cajero, "cajero"), deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
  });

  it("muestra el nombre del personal y la acción en palabras; filtra por persona y categoría y pagina con 'ver más'", async () => {
    const { deps, adminCtx, datos, cajero, ana } = await conReportes();
    const registro = (id: number, usuarioId: string, accion: string) => ({ id, creadoEn: new Date(AHORA.getTime() - id * 60_000), usuarioId, accion, antes: null, despues: { motivo: "No coincide" } });
    for (let id = 1; id <= 55; id++) datos.auditoria.push(registro(id, cajero.id, "venta.cobrar"));
    datos.auditoria.push(registro(60, cajero.id, "pago.rechazar"), registro(61, ana.id, "evento.solicitar"));

    const primera = await listarAuditoria({}, adminCtx, deps);
    expect(primera.filas).toHaveLength(50);
    expect(primera.hayMas).toBe(true);
    expect(primera.filas[0]).toMatchObject({ id: 61, usuarioNombre: ana.nombre, texto: "Solicitó un evento" });
    expect(primera.personas.map(({ id }) => id)).toContain(cajero.id);

    const segunda = await listarAuditoria({ antesDe: primera.filas.at(-1)?.id }, adminCtx, deps);
    expect(segunda.hayMas).toBe(false);

    const pagos = await listarAuditoria({ usuarioId: cajero.id, categoria: "pagos" }, adminCtx, deps);
    expect(pagos.filas).toEqual([expect.objectContaining({ id: 60, usuarioNombre: cajero.nombre, texto: "Rechazó un pago", despues: { motivo: "No coincide" } })]);
  });
});
