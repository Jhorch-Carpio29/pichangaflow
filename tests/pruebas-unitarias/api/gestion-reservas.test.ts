import { esquemaDevoluciones, esquemaReserva } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { listarDevoluciones, marcarDevolucionHecha, marcarInasistencia } from "../../../apps/api/src/application/casos-de-uso/caja/devoluciones";
import { abrirTurno, movimientosDelTurno, turnoActual } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { agendaDelDia } from "../../../apps/api/src/application/casos-de-uso/reservas/agenda";
import { cancelarReserva, reprogramarReserva } from "../../../apps/api/src/application/casos-de-uso/reservas/mis-reservas";
import { subirCaptura } from "../../../apps/api/src/application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { confirmarPago } from "../../../apps/api/src/application/casos-de-uso/reservas/verificar";
import { AHORA, en, PNG, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;
/** 9 horas antes del turno de las 19:00: ya pasó el plazo de 24 horas de la política. */
const TARDE = new Date("2030-01-07T10:00:00-05:00");

/** El cajero con su turno abierto (S/ 50) y Ana con dos reservas pagadas: 19:00 (S/ 90) y 10:00 (S/ 60). */
async function conReservasPagadas() {
  const base = await preparar();
  const ana = base.como(base.ana);
  const caja = base.como(base.cajero, "cajero");
  await abrirTurno(5_000, caja, base.deps, AHORA);

  const pagar = async (hora: string) => {
    const reserva = await separarTurnos({ canchaId: base.cancha.id, inicio: en(hora), turnos: 1 }, ana, base.deps, AHORA);
    await subirCaptura(reserva.id, PNG, { medio: "yape" }, ana, base.deps);
    return confirmarPago(reserva.id, caja, direccionDe, base.deps);
  };

  return { ...base, comoAna: ana, caja, noche: await pagar("19:00"), manana: await pagar("10:00") };
}

type Base = Awaited<ReturnType<typeof conReservasPagadas>>;

const estadoA = async (base: Base, hora: string) =>
  (await consultarDisponibilidad("2030-01-07", base.empresa, base.deps, AHORA)).turnos.find((turno) => turno.inicio.endsWith(`T${hora}:00-05:00`))?.estado;
const efectivoEsperado = async (base: Base) => (await turnoActual(base.caja, base.deps, AHORA))?.esperado.efectivo;

describe("el personal cancela (FR-011)", () => {
  it("una pagada dentro del plazo: libera el turno para todos y deja la devolución pendiente", async () => {
    const base = await conReservasPagadas();

    const { reserva, devolucion } = await cancelarReserva(base.noche.id, base.caja, direccionDe, base.deps, AHORA);

    expect(reserva).toMatchObject({ estado: "cancelada", motivo: "Cancelada por el complejo" });
    expect(devolucion).toBe(9_000);
    expect(await estadoA(base, "19:00")).toBe("disponible");
    const pendientes = await listarDevoluciones("pendiente", base.caja, base.deps);
    expect(esquemaDevoluciones.parse(pendientes)).toMatchObject([{ monto: 9_000, estado: "pendiente", reserva: { id: base.noche.id, canchaNombre: "Uno" } }]);
    expect(base.sala.avisos.map(({ aviso }) => aviso)).toContainEqual({ tipo: "caja" });
  });

  it("fuera del plazo: se cancela sin devolución", async () => {
    const base = await conReservasPagadas();

    expect((await cancelarReserva(base.noche.id, base.caja, direccionDe, base.deps, TARDE)).devolucion).toBeNull();
    expect(await listarDevoluciones(undefined, base.caja, base.deps)).toEqual([]);
  });
});

describe("el personal reprograma (FR-011)", () => {
  it("a un turno más caro cobra la diferencia en su turno de caja y no queda nada por cobrar", async () => {
    const base = await conReservasPagadas();

    const movida = await reprogramarReserva(base.manana.id, { canchaId: base.cancha.id, inicio: en("20:00"), medio: "efectivo" }, base.caja, base.deps, AHORA);

    expect(esquemaReserva.parse(movida)).toMatchObject({ inicio: "2030-01-08T01:00:00.000Z", reprogramada: true, diferenciaPorCobrar: 0 });
    expect((await movimientosDelTurno(base.caja, base.deps)).map(({ tipo, medio, monto }) => ({ tipo, medio, monto }))).toEqual([{ tipo: "diferencia", medio: "efectivo", monto: 3_000 }]);
    expect(await efectivoEsperado(base)).toBe(8_000);
    expect(await estadoA(base, "10:00")).toBe("disponible");
  });

  it("sin medio o sin turno abierto no la mueve", async () => {
    const base = await conReservasPagadas();
    const pedido = { canchaId: base.cancha.id, inicio: en("20:00") };

    await expect(reprogramarReserva(base.manana.id, pedido, base.caja, base.deps, AHORA)).rejects.toMatchObject({ codigo: "datos_invalidos" });
    await expect(reprogramarReserva(base.manana.id, { ...pedido, medio: "yape" }, base.como(base.beto, "admin_empresa"), base.deps, AHORA)).rejects.toMatchObject({
      codigo: "sin_turno_caja",
    });
    expect(await estadoA(base, "10:00")).toBe("reservado");
    expect((await movimientosDelTurno(base.caja, base.deps)).length).toBe(0);
  });

  it("a un turno más barato no devuelve nada ni toca la caja; y solo una vez", async () => {
    const base = await conReservasPagadas();
    const pedido = { canchaId: base.cancha.id, inicio: en("09:00") };

    expect(await reprogramarReserva(base.noche.id, pedido, base.caja, base.deps, AHORA)).toMatchObject({ monto: 9_000, diferenciaPorCobrar: 0 });
    expect(await movimientosDelTurno(base.caja, base.deps)).toEqual([]);
    await expect(reprogramarReserva(base.noche.id, { ...pedido, inicio: en("12:00") }, base.caja, base.deps, AHORA)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });

  it("fuera del plazo no se reprograma", async () => {
    const base = await conReservasPagadas();
    await expect(reprogramarReserva(base.noche.id, { canchaId: base.cancha.id, inicio: en("21:00") }, base.caja, base.deps, TARDE)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });
});

describe("devoluciones (FR-012, RF-PAG-07)", () => {
  async function conDevolucion() {
    const base = await conReservasPagadas();
    await cancelarReserva(base.noche.id, base.comoAna, direccionDe, base.deps, AHORA);
    const [pendiente] = await listarDevoluciones("pendiente", base.caja, base.deps);
    return { ...base, devolucion: pendiente as NonNullable<typeof pendiente> };
  }

  it("en efectivo: queda con quién y cuándo, y resta del efectivo esperado del turno (prueba independiente de la US5)", async () => {
    const base = await conDevolucion();

    const hecha = await marcarDevolucionHecha(base.devolucion.id, { medio: "efectivo" }, base.caja, base.deps);

    expect(hecha).toMatchObject({ estado: "hecha", medio: "efectivo", hechaPor: "caja" });
    expect(hecha.hechaEn).not.toBeNull();
    expect(await efectivoEsperado(base)).toBe(-4_000);
    expect(await listarDevoluciones("pendiente", base.caja, base.deps)).toEqual([]);
    expect(await listarDevoluciones("hecha", base.caja, base.deps)).toHaveLength(1);
  });

  it("un doble clic no la resta dos veces", async () => {
    const base = await conDevolucion();

    await marcarDevolucionHecha(base.devolucion.id, { medio: "efectivo" }, base.caja, base.deps);
    await expect(marcarDevolucionHecha(base.devolucion.id, { medio: "efectivo" }, base.caja, base.deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });

    expect((await movimientosDelTurno(base.caja, base.deps)).filter((movimiento) => movimiento.tipo === "devolucion")).toHaveLength(1);
  });

  it("por Yape o Plin no toca el efectivo; en efectivo sin turno abierto, sigue pendiente", async () => {
    const base = await conDevolucion();
    const admin = base.como(base.beto, "admin_empresa");

    await expect(marcarDevolucionHecha(base.devolucion.id, { medio: "efectivo" }, admin, base.deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    expect(await listarDevoluciones("pendiente", base.caja, base.deps)).toHaveLength(1);

    expect(await marcarDevolucionHecha(base.devolucion.id, { medio: "plin", operacion: "OP-123" }, admin, base.deps)).toMatchObject({ estado: "hecha", medio: "plin" });
    expect(await efectivoEsperado(base)).toBe(5_000);
  });

  it("una que no existe", async () => {
    const base = await conDevolucion();
    await expect(marcarDevolucionHecha(crypto.randomUUID(), { medio: "yape" }, base.caja, base.deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("inasistencia (FR-013)", () => {
  const A_LAS = (hora: string) => new Date(en(hora));

  it("desde 15 minutos después del inicio de una pagada: no se presentó, sin devolución", async () => {
    const base = await conReservasPagadas();

    await expect(marcarInasistencia(base.noche.id, base.caja, base.deps, A_LAS("19:14"))).rejects.toMatchObject({ codigo: "accion_no_permitida" });

    const marcada = await marcarInasistencia(base.noche.id, base.caja, base.deps, A_LAS("19:15"));
    expect(marcada).toMatchObject({ estado: "no_se_presento", motivo: "No se presentó" });
    expect(await listarDevoluciones(undefined, base.caja, base.deps)).toEqual([]);
    await expect(marcarInasistencia(base.noche.id, base.caja, base.deps, A_LAS("19:30"))).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });

  it("solo de reservas pagadas", async () => {
    const base = await conReservasPagadas();
    const separada = await separarTurnos({ canchaId: base.cancha.id, inicio: en("15:00"), turnos: 1 }, base.comoAna, base.deps, AHORA);
    await expect(marcarInasistencia(separada.id, base.caja, base.deps, A_LAS("16:00"))).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });

  it("la agenda dice qué puede hacer el personal con cada reserva y sigue mostrando la inasistencia", async () => {
    const base = await conReservasPagadas();

    const antes = await agendaDelDia("2030-01-07", base.caja, base.deps, A_LAS("19:20"));
    expect(antes.reservas.map((reserva) => [reserva.inicio, reserva.acciones?.inasistencia, reserva.acciones?.cancelar])).toEqual([
      ["2030-01-07T15:00:00.000Z", true, false],
      ["2030-01-08T00:00:00.000Z", true, false],
    ]);
    expect((await agendaDelDia("2030-01-07", base.caja, base.deps, AHORA)).reservas[1]?.acciones).toMatchObject({ cancelar: true, reprogramar: true, devolucion: 9_000, inasistencia: false });

    await marcarInasistencia(base.noche.id, base.caja, base.deps, A_LAS("19:20"));
    const despues = await agendaDelDia("2030-01-07", base.caja, base.deps, A_LAS("19:20"));
    expect(despues.reservas.map((reserva) => reserva.estado)).toEqual(["pagada", "no_se_presento"]);
    expect(despues.reservas[1]?.acciones?.inasistencia).toBe(false);
  });
});
