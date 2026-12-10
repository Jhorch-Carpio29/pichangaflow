import type { PanelGlobal, Suscripcion } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { contextoPlataforma, estadoSuscripcion, instruccionesPlataforma, periodoDelPago, sumarMeses } from "../../../apps/api/src/domain/plataforma/plataforma";

describe("meses de suscripción (RF-AG-09)", () => {
  it("suma meses de calendario y usa el último día si el día no existe", () => {
    expect(sumarMeses("2026-12-09", 1)).toBe("2027-01-09");
    expect(sumarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(sumarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(sumarMeses("2026-03-15", 12)).toBe("2027-03-15");
  });

  it("corre desde el vencimiento vigente; si ya venció o no hay pagos, desde hoy", () => {
    expect(periodoDelPago("2027-01-20", "2026-12-09", 2)).toEqual({ desde: "2027-01-20", hasta: "2027-03-20" });
    expect(periodoDelPago("2026-11-30", "2026-12-09", 1)).toEqual({ desde: "2026-12-09", hasta: "2027-01-09" });
    expect(periodoDelPago(null, "2026-12-09", 1)).toEqual({ desde: "2026-12-09", hasta: "2027-01-09" });
  });

  it("estado: sin pagos, vencida, por vencer (7 días o menos) o al día", () => {
    expect(estadoSuscripcion(null, "2026-12-09")).toBe("sin_pagos");
    expect(estadoSuscripcion("2026-12-08", "2026-12-09")).toBe("vencida");
    expect(estadoSuscripcion("2026-12-09", "2026-12-09")).toBe("por_vencer");
    expect(estadoSuscripcion("2026-12-16", "2026-12-09")).toBe("por_vencer");
    expect(estadoSuscripcion("2026-12-17", "2026-12-09")).toBe("al_dia");
  });
});

describe("robot del panel global (RF-AG-10, RF-IA-05)", () => {
  const cifras = { reservas: 4, ventas: 1250, mensajes: 9 };
  const panel: PanelGlobal = {
    hoy: "2026-12-09",
    empresas: { activas: 2, suspendidas: 1, conError: 0, preparando: 0 },
    totalHoy: cifras,
    totalMes: { reservas: 40, ventas: 99000, mensajes: 120 },
    porEmpresa: [{ id: "11111111-1111-4111-8111-111111111111", nombre: "Canchas Lima", subdominio: "canchas-lima", estado: "activa", hoy: cifras, mes: cifras }],
    errores: [],
  };
  const suscripciones: Suscripcion[] = [
    { empresaId: "11111111-1111-4111-8111-111111111111", nombre: "Canchas Lima", estadoEmpresa: "activa", plan: "Básico", precioMensual: 9900, pagadaHasta: "2026-12-12", estado: "por_vencer" },
  ];

  it("lleva la guía del menú, las cifras por empresa y las suscripciones", () => {
    const texto = contextoPlataforma(panel, suscripciones, [{ titulo: "Crear cuenta", texto: "Desde Ingresar." }]);
    expect(texto).toContain("Auditoría global");
    expect(texto).toContain("2 activas, 1 suspendidas");
    expect(texto).toContain("ventas de tienda por S/ 990.00");
    expect(texto).toContain("Canchas Lima (activa): 4 reservas, S/ 12.50, 9 mensajes");
    expect(texto).toContain("plan Básico (S/ 99.00 al mes), por vencer, pagada hasta 2026-12-12");
    expect(texto).toContain("Crear cuenta: Desde Ingresar.");
  });

  it("las instrucciones prohíben datos de personas y cambios", () => {
    const sistema = instruccionesPlataforma("2026-12-09", "x");
    expect(sistema).toContain("PichangaFlow");
    expect(sistema).toContain("No conoces datos de personas");
    expect(sistema).toContain("Tú solo lees");
    expect(sistema).toContain("<datos_de_la_plataforma>");
  });
});
