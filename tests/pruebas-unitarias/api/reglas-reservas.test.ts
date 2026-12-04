import { esquemaNuevaReserva, POLITICAS_POR_DEFECTO, type Turno } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import {
  correspondeDevolucion,
  elegirTurnosSeguidos,
  rangoSeparable,
  validarAnticipacion,
  validarLimiteSeparaciones,
  validarReprogramacion,
  validarTransicion,
  venceEn,
} from "../../../apps/api/src/domain/reservas/reglas";

const turno = (hora: string, extra: Partial<Turno> = {}): Turno => {
  const [h = 0] = hora.split(":").map(Number);
  const fin = `${String(h + 1).padStart(2, "0")}:00`;
  return { canchaId: "c1", inicio: `2026-12-07T${hora}:00-05:00`, fin: `2026-12-07T${fin}:00-05:00`, precio: 6000, estado: "disponible", motivo: null, ...extra };
};

const TURNOS = [turno("18:00"), turno("19:00", { precio: 9000 }), turno("20:00", { precio: 9000 }), turno("21:00", { estado: "reservado" }), turno("22:00")];

const AHORA = new Date("2026-12-07T10:00:00-05:00");

describe("estados de la reserva", () => {
  it("solo permite los cambios del flujo", () => {
    expect(() => validarTransicion("separada", "por_verificar")).not.toThrow();
    expect(() => validarTransicion("por_verificar", "pagada")).not.toThrow();
    expect(() => validarTransicion("pagada", "cancelada")).not.toThrow();
    expect(() => validarTransicion("separada", "pagada")).toThrow(expect.objectContaining({ codigo: "transicion_invalida" }));
    expect(() => validarTransicion("vencida", "separada")).toThrow();
    expect(() => validarTransicion("cancelada", "pagada")).toThrow();
  });
});

describe("elegir turnos seguidos", () => {
  it("suma los precios de varios turnos pegados", () => {
    expect(elegirTurnosSeguidos(TURNOS, "2026-12-07T18:00:00-05:00", 3)).toEqual({
      inicio: "2026-12-07T18:00:00-05:00",
      fin: "2026-12-07T21:00:00-05:00",
      monto: 24000,
    });
  });

  it("acepta el inicio con otro desfase si es el mismo instante", () => {
    expect(elegirTurnosSeguidos(TURNOS, "2026-12-07T23:00:00Z", 1).monto).toBe(6000);
  });

  it("rechaza turnos ocupados, inexistentes, sin precio o fuera del límite", () => {
    expect(() => elegirTurnosSeguidos(TURNOS, "2026-12-07T20:00:00-05:00", 2)).toThrow(expect.objectContaining({ codigo: "turno_ocupado" }));
    expect(() => elegirTurnosSeguidos(TURNOS, "2026-12-07T07:00:00-05:00", 1)).toThrow(expect.objectContaining({ codigo: "turno_ocupado" }));
    expect(() => elegirTurnosSeguidos(TURNOS, "2026-12-07T22:00:00-05:00", 2)).toThrow(expect.objectContaining({ codigo: "turno_ocupado" }));
    expect(() => elegirTurnosSeguidos([turno("18:00", { precio: null, estado: "sin_precio" })], "2026-12-07T18:00:00-05:00", 1)).toThrow();
    expect(() => elegirTurnosSeguidos(TURNOS, "2026-12-07T18:00:00-05:00", 5)).toThrow(expect.objectContaining({ codigo: "datos_invalidos" }));
    expect(() => elegirTurnosSeguidos(TURNOS, "2026-12-07T18:00:00-05:00", 0)).toThrow();
  });

  it("rechaza turnos que no están pegados", () => {
    const conHueco = [turno("18:00"), { ...turno("20:00"), inicio: "2026-12-07T19:30:00-05:00" }];
    expect(() => elegirTurnosSeguidos(conHueco, "2026-12-07T18:00:00-05:00", 2)).toThrow("seguidos");
  });

  it("el pedido valida de 1 a 4 turnos", () => {
    const base = { canchaId: crypto.randomUUID(), inicio: "2026-12-07T18:00:00-05:00" };
    expect(esquemaNuevaReserva.safeParse({ ...base, turnos: 4 }).success).toBe(true);
    expect(esquemaNuevaReserva.safeParse({ ...base, turnos: 5 }).success).toBe(false);
    expect(esquemaNuevaReserva.safeParse({ ...base, inicio: "2026-12-07 18:00", turnos: 1 }).success).toBe(false);
  });
});

describe("tiempos de la política", () => {
  const politicas = { ...POLITICAS_POR_DEFECTO, anticipacionMinHoras: 2, anticipacionMaxDias: 7 };

  it("calcula desde y hasta cuándo se puede separar", () => {
    const { desde, hasta } = rangoSeparable(AHORA, politicas);
    expect(desde.toISOString()).toBe("2026-12-07T17:00:00.000Z");
    expect(hasta.toISOString()).toBe("2026-12-14T15:00:00.000Z");
  });

  it("rechaza turnos muy próximos o muy lejanos", () => {
    expect(() => validarAnticipacion(new Date("2026-12-07T11:00:00-05:00"), AHORA, politicas)).toThrow("muy pronto");
    expect(() => validarAnticipacion(new Date("2026-12-20T11:00:00-05:00"), AHORA, politicas)).toThrow("7 días");
    expect(() => validarAnticipacion(new Date("2026-12-08T11:00:00-05:00"), AHORA, politicas)).not.toThrow();
  });

  it("la separación vence según la política", () => {
    expect(venceEn(AHORA, 5).toISOString()).toBe("2026-12-07T15:05:00.000Z");
  });

  it("limita las reservas separadas a la vez", () => {
    expect(() => validarLimiteSeparaciones(1)).not.toThrow();
    expect(() => validarLimiteSeparaciones(2)).toThrow(expect.objectContaining({ codigo: "limite_alcanzado" }));
  });

  it("devuelve el dinero solo con la anticipación del plazo", () => {
    expect(correspondeDevolucion(new Date("2026-12-08T10:00:00-05:00"), AHORA, 24)).toBe(true);
    expect(correspondeDevolucion(new Date("2026-12-08T09:59:00-05:00"), AHORA, 24)).toBe(false);
  });

  it("reprograma una sola vez una reserva pagada dentro del plazo", () => {
    const pagada = { estado: "pagada" as const, reprogramada: false, inicio: new Date("2026-12-09T18:00:00-05:00") };

    expect(() => validarReprogramacion(pagada, AHORA, 24)).not.toThrow();
    expect(() => validarReprogramacion({ ...pagada, reprogramada: true }, AHORA, 24)).toThrow("una vez");
    expect(() => validarReprogramacion({ ...pagada, estado: "separada" }, AHORA, 24)).toThrow("pagadas");
    expect(() => validarReprogramacion({ ...pagada, inicio: new Date("2026-12-07T20:00:00-05:00") }, AHORA, 24)).toThrow("24 horas");
  });
});
