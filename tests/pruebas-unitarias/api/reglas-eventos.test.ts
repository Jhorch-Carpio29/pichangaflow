import { esquemaNuevoEvento, esquemaPlaca, esquemaSolicitudEvento } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { montoDeEstadia, minutosDeEstadia } from "../../../apps/api/src/domain/cochera/cochera";
import {
  calcularAdelanto,
  calcularTotal,
  montoADevolver,
  rangoDelEvento,
  validarAjuste,
  validarDias,
  validarPago,
  validarTransicionEvento,
  venceAdelanto,
} from "../../../apps/api/src/domain/eventos/eventos";

const SOLICITUD = {
  tipo: "campeonato",
  primerDia: "2030-01-12",
  ultimoDia: "2030-01-13",
  canchas: ["7c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f"],
  asistentes: 80,
  contacto: { nombre: "Luis Quispe", celular: "987111222" },
};

describe("reglas de eventos", () => {
  it("total: días por la suma de las tarifas de las canchas, o por la del complejo", () => {
    const base = { primerDia: "2030-01-12", ultimoDia: "2030-01-13", tarifaComplejo: 100_000 };
    expect(calcularTotal({ ...base, complejoCompleto: false, canchas: [{ tarifaDia: 40_000 }] })).toBe(80_000);
    expect(calcularTotal({ ...base, complejoCompleto: false, canchas: [{ tarifaDia: 40_000 }, { tarifaDia: 30_000 }] })).toBe(140_000);
    expect(calcularTotal({ ...base, complejoCompleto: true, canchas: [] })).toBe(200_000);
  });

  it("un espacio sin tarifa por día deja el total por definir", () => {
    const base = { primerDia: "2030-01-12", ultimoDia: "2030-01-12" };
    expect(calcularTotal({ ...base, complejoCompleto: false, tarifaComplejo: null, canchas: [{ tarifaDia: 40_000 }, { tarifaDia: null }] })).toBeNull();
    expect(calcularTotal({ ...base, complejoCompleto: true, tarifaComplejo: null, canchas: [] })).toBeNull();
    expect(() => calcularTotal({ ...base, complejoCompleto: false, tarifaComplejo: null, canchas: [] })).toThrow("Elige al menos una cancha");
  });

  it("cambiar el total pide motivo", () => {
    expect(() => validarAjuste(80_000, 70_000, undefined)).toThrow("motivo");
    expect(() => validarAjuste(80_000, 70_000, "Cliente frecuente")).not.toThrow();
    expect(() => validarAjuste(80_000, undefined, undefined)).not.toThrow();
  });

  it("el cliente pide desde mañana y el admin desde hoy (hora de Lima)", () => {
    const ahora = new Date("2030-01-12T04:00:00Z"); // 11 de enero, 11 p. m. en Lima
    expect(() => validarDias("2030-01-11", ahora, false)).toThrow("desde mañana");
    expect(() => validarDias("2030-01-12", ahora, false)).not.toThrow();
    expect(() => validarDias("2030-01-11", ahora, true)).not.toThrow();
    expect(() => validarDias("2030-01-10", ahora, true)).toThrow("ya pasó");
  });

  it("adelanto redondeado hacia arriba y vencimiento a los días de la política", () => {
    expect(calcularAdelanto(80_000, 50)).toBe(40_000);
    expect(calcularAdelanto(1_001, 50)).toBe(501);
    expect(venceAdelanto(new Date("2030-01-01T15:00:00Z"), 3).toISOString()).toBe("2030-01-04T15:00:00.000Z");
  });

  it("los días van de medianoche a medianoche en Lima", () => {
    const { inicio, fin } = rangoDelEvento("2030-01-12", "2030-01-13");
    expect(inicio.toISOString()).toBe("2030-01-12T05:00:00.000Z");
    expect(fin.toISOString()).toBe("2030-01-14T05:00:00.000Z");
  });

  it("devolución: todo a tiempo o si el complejo lo decide; si no, solo lo pagado sobre el adelanto", () => {
    const base = { pagado: 80_000, adelanto: 40_000, inicio: new Date("2030-01-12T05:00:00Z"), cancelacionHoras: 24, devolverTodo: false };
    expect(montoADevolver({ ...base, ahora: new Date("2030-01-10T05:00:00Z") })).toBe(80_000);
    expect(montoADevolver({ ...base, ahora: new Date("2030-01-11T12:00:00Z") })).toBe(40_000);
    expect(montoADevolver({ ...base, ahora: new Date("2030-01-11T12:00:00Z"), devolverTodo: true })).toBe(80_000);
    expect(montoADevolver({ ...base, pagado: 30_000, ahora: new Date("2030-01-11T12:00:00Z") })).toBe(0);
  });

  it("estados: solo las transiciones del documento", () => {
    expect(() => validarTransicionEvento("solicitado", "aprobado")).not.toThrow();
    expect(() => validarTransicionEvento("aprobado", "confirmado")).not.toThrow();
    expect(() => validarTransicionEvento("solicitado", "confirmado")).toThrow("ya no se puede");
    expect(() => validarTransicionEvento("cancelado", "aprobado")).toThrow("ya no se puede");
  });

  it("un pago nunca pasa el saldo ni entra a un evento cerrado", () => {
    expect(() => validarPago("aprobado", 80_000, 0, 40_000)).not.toThrow();
    expect(() => validarPago("confirmado", 80_000, 40_000, 40_001)).toThrow("saldo");
    expect(() => validarPago("solicitado", 80_000, 0, 1)).toThrow("no recibe pagos");
  });

  it("la solicitud valida días, máximo 30 y aforo solo en conciertos", () => {
    expect(esquemaSolicitudEvento.safeParse(SOLICITUD).success).toBe(true);
    expect(esquemaSolicitudEvento.safeParse({ ...SOLICITUD, ultimoDia: "2030-01-11" }).error?.issues[0]?.message).toBe("El último día no puede ser antes del primero.");
    expect(esquemaSolicitudEvento.safeParse({ ...SOLICITUD, ultimoDia: "2030-02-12" }).error?.issues[0]?.message).toBe("Un evento dura como máximo 30 días.");
    expect(esquemaSolicitudEvento.safeParse({ ...SOLICITUD, aforo: 300 }).success).toBe(false);
    expect(esquemaSolicitudEvento.safeParse({ ...SOLICITUD, tipo: "concierto" }).success).toBe(false);
    expect(esquemaSolicitudEvento.safeParse({ ...SOLICITUD, tipo: "concierto", aforo: 300, canchas: "complejo" }).success).toBe(true);
    expect(esquemaNuevoEvento.safeParse({ ...SOLICITUD, cliente: { tipo: "cuenta", correo: "ANA@ejemplo.pe" } }).data?.cliente).toEqual({ tipo: "cuenta", correo: "ana@ejemplo.pe" });
  });
});

describe("reglas de cochera", () => {
  it("cada hora iniciada se cobra y las horas gratis solo con reserva", () => {
    expect(minutosDeEstadia(new Date("2030-01-12T20:00:00Z"), new Date("2030-01-12T22:10:59Z"))).toBe(130);
    expect(montoDeEstadia({ minutos: 130, tarifaHora: 300, horasGratis: 2, conReserva: false })).toBe(900);
    expect(montoDeEstadia({ minutos: 130, tarifaHora: 300, horasGratis: 2, conReserva: true })).toBe(300);
    expect(montoDeEstadia({ minutos: 90, tarifaHora: 300, horasGratis: 2, conReserva: true })).toBe(0);
    expect(montoDeEstadia({ minutos: 0, tarifaHora: 300, horasGratis: 0, conReserva: false })).toBe(300);
  });

  it("la placa se guarda en mayúsculas y sin guiones", () => {
    expect(esquemaPlaca.parse(" abc-123 ")).toBe("ABC123");
    expect(esquemaPlaca.safeParse("A1").success).toBe(false);
  });
});
