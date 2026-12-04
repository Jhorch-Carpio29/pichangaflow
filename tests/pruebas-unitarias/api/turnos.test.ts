import { aHora, aMinutos, esquemaHorario, esquemaTarifa, esquemaTarifasCancha, type DiaHorario, type Horario, type Tarifa } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { buscarCruces, precioEn, validarTarifas } from "../../../apps/api/src/domain/complejo/tarifas";
import { calcularTurnos, diaDeLaSemana, sumarDias, type CanchaParaTurnos, type EntradaTurnos } from "../../../apps/api/src/domain/complejo/turnos";

// 2026-12-07 es lunes; 2026-12-08 (martes) es feriado: Inmaculada Concepción.
const LUNES = "2026-12-07";
const MARTES = "2026-12-08";

const dias = (apertura: string, cierre: string, cambios: Partial<Record<number, Partial<DiaHorario>>> = {}): DiaHorario[] =>
  ([1, 2, 3, 4, 5, 6, 7] as const).map((dia) => ({ dia, abre: true, apertura, cierre, ...cambios[dia] }));

const HORARIO: Horario = { duracionTurno: 60, dias: dias("08:00", "23:00") };

const TARIFAS: Tarifa[] = [
  { dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 },
  { dias: [1, 2, 3, 4, 5, 6, 7], desde: "18:00", hasta: "24:00", precio: 9000 },
];

const CANCHA: CanchaParaTurnos = { id: "c1", estado: "activa", precioFeriado: 12000, tarifas: TARIFAS };

const entrada = (cambios: Partial<EntradaTurnos> = {}): EntradaTurnos => ({
  fecha: LUNES,
  horario: HORARIO,
  canchas: [CANCHA],
  feriados: new Map(),
  cierres: new Map(),
  bloqueos: [],
  ...cambios,
});

const hora = (inicio: string) => inicio.slice(11, 16);

describe("horas y fechas", () => {
  it("convierte horas y minutos, con 24:00 como fin del día", () => {
    expect([aMinutos("00:00"), aMinutos("19:30"), aMinutos("24:00")]).toEqual([0, 1170, 1440]);
    expect([aHora(0), aHora(1170), aHora(1440 + 60)]).toEqual(["00:00", "19:30", "01:00"]);
  });

  it("suma días y reconoce el día de la semana sin depender de la zona horaria", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect([diaDeLaSemana(LUNES), diaDeLaSemana("2026-12-13")]).toEqual([1, 7]);
  });
});

describe("validación de horario y tarifas", () => {
  it("el horario tiene los 7 días una vez y no abre y cierra a la misma hora", () => {
    expect(esquemaHorario.safeParse(HORARIO).success).toBe(true);
    expect(esquemaHorario.safeParse({ ...HORARIO, duracionTurno: 45 }).success).toBe(false);
    expect(esquemaHorario.safeParse({ ...HORARIO, dias: HORARIO.dias.slice(1) }).success).toBe(false);
    expect(esquemaHorario.safeParse({ ...HORARIO, dias: dias("08:00", "08:00") }).success).toBe(false);
    expect(esquemaHorario.safeParse({ ...HORARIO, dias: dias("08:00", "08:00", { 1: { abre: false } }).map((dia) => ({ ...dia, abre: false })) }).success).toBe(true);
  });

  it("cada franja tiene días, un fin después del inicio y un precio razonable", () => {
    expect(esquemaTarifa.safeParse(TARIFAS[0]).success).toBe(true);
    expect(esquemaTarifa.safeParse({ ...TARIFAS[0], dias: [] }).success).toBe(false);
    expect(esquemaTarifa.safeParse({ ...TARIFAS[0], dias: [1, 1] }).success).toBe(false);
    expect(esquemaTarifa.safeParse({ ...TARIFAS[0], desde: "18:00", hasta: "08:00" }).success).toBe(false);
    expect(esquemaTarifa.safeParse({ ...TARIFAS[0], precio: 50 }).success).toBe(false);
    expect(esquemaTarifasCancha.safeParse({ tarifas: TARIFAS, precioFeriado: null }).success).toBe(true);
  });

  it("detecta franjas que se cruzan en el mismo día y nombra el día", () => {
    expect(buscarCruces(TARIFAS)).toEqual([]);

    const cruzadas: Tarifa[] = [...TARIFAS, { dias: [6], desde: "20:00", hasta: "22:00", precio: 10000 }];
    expect(buscarCruces(cruzadas)).toEqual(["Sábado: 18:00–24:00 y 20:00–22:00"]);
    expect(() => validarTarifas(cruzadas)).toThrow(/Sábado: 18:00–24:00 y 20:00–22:00/);
    expect(() => validarTarifas(TARIFAS)).not.toThrow();
  });

  it("franjas pegadas (una termina cuando empieza la otra) no se cruzan", () => {
    expect(precioEn(TARIFAS, 1, aMinutos("17:59"))).toBe(6000);
    expect(precioEn(TARIFAS, 1, aMinutos("18:00"))).toBe(9000);
    expect(precioEn(TARIFAS, 1, aMinutos("07:00"))).toBeNull();
  });
});

describe("cálculo de turnos (SC-002)", () => {
  it("lunes de 08:00 a 23:00 con turnos de 60 min: 15 turnos, el de 19:00 cuesta S/ 90", () => {
    const { turnos, cerrado } = calcularTurnos(entrada());

    expect(cerrado).toBe(false);
    expect(turnos).toHaveLength(15);
    expect(turnos[0]).toEqual({ canchaId: "c1", inicio: "2026-12-07T08:00:00-05:00", fin: "2026-12-07T09:00:00-05:00", precio: 6000, estado: "disponible", motivo: null });
    expect(turnos.find((turno) => hora(turno.inicio) === "19:00")?.precio).toBe(9000);
  });

  it("con turnos de 90 min no ofrece el último turno incompleto", () => {
    const { turnos } = calcularTurnos(entrada({ horario: { ...HORARIO, duracionTurno: 90 } }));

    // De 08:00 a 23:00 hay 900 min: entran 10 turnos de 90.
    expect(turnos).toHaveLength(10);
    expect(turnos.at(-1)?.fin).toBe("2026-12-07T23:00:00-05:00");

    const corto = calcularTurnos(entrada({ horario: { duracionTurno: 90, dias: dias("08:00", "12:00") } }));
    expect(corto.turnos.map((turno) => hora(turno.inicio))).toEqual(["08:00", "09:30"]);
  });

  it("un horario que cruza la medianoche sigue al día siguiente con su tarifa", () => {
    const tarifas: Tarifa[] = [
      { dias: [1], desde: "18:00", hasta: "24:00", precio: 9000 },
      { dias: [2], desde: "00:00", hasta: "02:00", precio: 7000 },
    ];
    const { turnos } = calcularTurnos(entrada({ horario: { duracionTurno: 60, dias: dias("18:00", "01:00") }, canchas: [{ ...CANCHA, tarifas }] }));

    expect(turnos.map((turno) => hora(turno.inicio))).toEqual(["18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00"]);
    expect(turnos.at(-1)).toMatchObject({ inicio: "2026-12-08T00:00:00-05:00", fin: "2026-12-08T01:00:00-05:00", precio: 7000 });
  });

  it("un turno sin tarifa sale 'sin precio'", () => {
    const { turnos } = calcularTurnos(entrada({ canchas: [{ ...CANCHA, tarifas: [TARIFAS[1] as Tarifa] }] }));

    expect(turnos.find((turno) => hora(turno.inicio) === "10:00")).toMatchObject({ precio: null, estado: "sin_precio" });
    expect(turnos.find((turno) => hora(turno.inicio) === "20:00")).toMatchObject({ precio: 9000, estado: "disponible" });
  });

  it("un feriado abierto usa el precio de feriado; sin él, la tarifa normal", () => {
    const feriados = new Map([[MARTES, "Inmaculada Concepción"]]);
    const conPrecio = calcularTurnos(entrada({ fecha: MARTES, feriados }));
    const sinPrecio = calcularTurnos(entrada({ fecha: MARTES, feriados, canchas: [{ ...CANCHA, precioFeriado: null }] }));

    expect(conPrecio.feriado).toBe("Inmaculada Concepción");
    expect(conPrecio.turnos.every((turno) => turno.precio === 12000)).toBe(true);
    expect(sinPrecio.turnos[0]?.precio).toBe(6000);
  });

  it("un día cerrado no tiene turnos, por horario, feriado cerrado o cierre propio", () => {
    const porHorario = calcularTurnos(entrada({ horario: { ...HORARIO, dias: dias("08:00", "23:00", { 1: { abre: false } }) } }));
    const porCierre = calcularTurnos(entrada({ cierres: new Map([[LUNES, "Inventario anual"]]) }));

    expect(porHorario).toMatchObject({ cerrado: true, turnos: [] });
    expect(porCierre).toEqual({ fecha: LUNES, cerrado: true, motivo: "Inventario anual", feriado: null, turnos: [] });
  });

  it("los bloqueos marcan solo los turnos que tocan, de una cancha o de todo el complejo", () => {
    const bloqueos = [
      { canchaId: "c1", inicio: new Date("2026-12-07T14:00:00-05:00"), fin: new Date("2026-12-07T16:00:00-05:00"), motivo: "Cambio de redes" },
      { canchaId: null, inicio: new Date("2026-12-07T21:30:00-05:00"), fin: new Date("2026-12-07T22:00:00-05:00"), motivo: "Corte de luz" },
    ];
    const otra: CanchaParaTurnos = { ...CANCHA, id: "c2" };
    const { turnos } = calcularTurnos(entrada({ canchas: [CANCHA, otra], bloqueos }));
    const bloqueados = turnos.filter((turno) => turno.estado === "bloqueado").map((turno) => `${turno.canchaId} ${hora(turno.inicio)} ${turno.motivo}`);

    expect(bloqueados).toEqual(["c1 14:00 Cambio de redes", "c1 15:00 Cambio de redes", "c1 21:00 Corte de luz", "c2 21:00 Corte de luz"]);
  });

  it("una cancha en mantenimiento sale en gris y una desactivada no tiene turnos", () => {
    const { turnos } = calcularTurnos(
      entrada({ canchas: [{ ...CANCHA, id: "c2", estado: "mantenimiento" }, { ...CANCHA, id: "c3", estado: "inactiva" }] }),
    );

    expect(new Set(turnos.map((turno) => turno.canchaId))).toEqual(new Set(["c2"]));
    expect(turnos.every((turno) => turno.estado === "mantenimiento" && turno.motivo === null)).toBe(true);
  });

  it("las reservas activas marcan sus turnos: separada o por verificar en proceso, pagada reservado", () => {
    const reservas = [
      { canchaId: "c1", inicio: new Date("2026-12-07T19:00:00-05:00"), fin: new Date("2026-12-07T21:00:00-05:00"), estado: "pagada" as const },
      { canchaId: "c1", inicio: new Date("2026-12-07T10:00:00-05:00"), fin: new Date("2026-12-07T11:00:00-05:00"), estado: "separada" as const },
      { canchaId: "c1", inicio: new Date("2026-12-07T12:00:00-05:00"), fin: new Date("2026-12-07T13:00:00-05:00"), estado: "por_verificar" as const },
      { canchaId: "otra", inicio: new Date("2026-12-07T08:00:00-05:00"), fin: new Date("2026-12-07T09:00:00-05:00"), estado: "pagada" as const },
    ];
    const { turnos } = calcularTurnos(entrada({ reservas }));
    const estadoA = (inicio: string) => turnos.find((turno) => hora(turno.inicio) === inicio)?.estado;

    expect([estadoA("08:00"), estadoA("10:00"), estadoA("12:00"), estadoA("19:00"), estadoA("20:00"), estadoA("21:00")]).toEqual([
      "disponible",
      "en_proceso",
      "en_proceso",
      "reservado",
      "reservado",
      "disponible",
    ]);
  });

  it("un bloqueo o el mantenimiento pesan más que una reserva", () => {
    const reservas = [{ canchaId: "c1", inicio: new Date("2026-12-07T14:00:00-05:00"), fin: new Date("2026-12-07T15:00:00-05:00"), estado: "pagada" as const }];
    const bloqueos = [{ canchaId: null, inicio: new Date("2026-12-07T14:00:00-05:00"), fin: new Date("2026-12-07T15:00:00-05:00"), motivo: "Corte de luz" }];

    expect(calcularTurnos(entrada({ reservas, bloqueos })).turnos.find((turno) => hora(turno.inicio) === "14:00")?.estado).toBe("bloqueado");
    expect(calcularTurnos(entrada({ reservas, canchas: [{ ...CANCHA, estado: "mantenimiento" }] })).turnos[6]?.estado).toBe("mantenimiento");
  });
});
