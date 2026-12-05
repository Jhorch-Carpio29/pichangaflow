import { esquemaCierreTurno, esquemaDocumentoComprobante, esquemaNuevaVenta, esquemaNuevoClienteMostrador, esquemaNuevoMovimiento, esquemaNuevoMovimientoInventario } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { calcularDiferencia, calcularEsperado, calcularVuelto, esTurnoLargo, validarEgreso, validarInasistencia } from "../../../apps/api/src/domain/caja/caja";
import { esStockBajo, stockTrasMovimiento, totalDeLineas, valorDeStock, mensajeSinStock } from "../../../apps/api/src/domain/tienda/tienda";

describe("cierre de caja (RF-CAJ-07)", () => {
  it("lo esperado es el inicial más los movimientos con su signo, por medio", () => {
    const esperado = calcularEsperado(10_000, [
      { medio: "efectivo", monto: 9_000 },
      { medio: "yape", monto: 6_000 },
      { medio: "efectivo", monto: -2_000 },
      { medio: "plin", monto: 350 },
      { medio: "yape", monto: -6_000 },
    ]);
    expect(esperado).toEqual({ efectivo: 17_000, yape: 0, plin: 350 });
  });

  it("la diferencia es lo contado menos lo esperado", () => {
    expect(calcularDiferencia({ efectivo: 7_500, yape: 0, plin: 400 }, { efectivo: 8_000, yape: 0, plin: 350 })).toEqual({ efectivo: -500, yape: 0, plin: 50 });
  });

  it("un egreso no saca más efectivo del que hay", () => {
    expect(() => validarEgreso(5_000, 5_000)).not.toThrow();
    expect(() => validarEgreso(5_001, 5_000)).toThrow("En caja solo hay S/ 50.00 en efectivo.");
  });

  it("un turno abierto más de 16 horas se resalta", () => {
    const abierto = new Date("2030-01-07T08:00:00-05:00");
    expect(esTurnoLargo(abierto, new Date("2030-01-07T23:59:00-05:00"))).toBe(false);
    expect(esTurnoLargo(abierto, new Date("2030-01-08T00:01:00-05:00"))).toBe(true);
  });
});

describe("cobros", () => {
  it("calcula el vuelto en efectivo y rechaza si no alcanza", () => {
    expect(calcularVuelto(9_000, "efectivo", 10_000)).toBe(1_000);
    expect(calcularVuelto(9_000, "efectivo", 9_000)).toBe(0);
    expect(calcularVuelto(9_000, "efectivo", undefined)).toBe(0);
    expect(() => calcularVuelto(9_000, "efectivo", 8_999)).toThrow("Lo recibido no alcanza: el total es S/ 90.00.");
    expect(calcularVuelto(9_000, "yape", null)).toBeNull();
  });

  it("la inasistencia se marca desde 15 minutos después del inicio (RF-CAJ-09)", () => {
    const inicio = new Date("2030-01-07T19:00:00-05:00");
    expect(() => validarInasistencia(inicio, new Date("2030-01-07T19:10:30-05:00"))).toThrow("Espera 5 min más");
    expect(() => validarInasistencia(inicio, new Date("2030-01-07T19:15:00-05:00"))).not.toThrow();
  });
});

describe("tienda (RF-POS)", () => {
  it("stock bajo, valor y total del carrito", () => {
    expect(esStockBajo(2, 2)).toBe(true);
    expect(esStockBajo(3, 2)).toBe(false);
    expect(valorDeStock(24, 150)).toBe(3_600);
    expect(totalDeLineas([{ cantidad: 2, precio: 250 }, { cantidad: 1, precio: 180 }])).toBe(680);
  });

  it("un ajuste nunca deja el stock negativo, con un mensaje claro", () => {
    expect(stockTrasMovimiento(10, -10)).toBe(0);
    expect(() => stockTrasMovimiento(3, -4)).toThrow("Solo hay 3 unidades");
    expect(mensajeSinStock("Agua", 0)).toBe("Agua se agotó.");
    expect(mensajeSinStock("Agua", 2)).toBe("De Agua solo quedan 2.");
  });
});

describe("esquemas de caja y tienda", () => {
  it("los movimientos manuales llevan monto positivo y motivo", () => {
    expect(esquemaNuevoMovimiento.safeParse({ tipo: "egreso", monto: 2_000, motivo: "Hielo" }).success).toBe(true);
    expect(esquemaNuevoMovimiento.safeParse({ tipo: "egreso", monto: 0, motivo: "Hielo" }).success).toBe(false);
    expect(esquemaNuevoMovimiento.safeParse({ tipo: "egreso", monto: 2_000, motivo: "" }).success).toBe(false);
    expect(esquemaNuevoMovimiento.safeParse({ tipo: "venta", monto: 2_000, motivo: "Hielo" }).success).toBe(false);
    expect(esquemaNuevoMovimiento.safeParse({ tipo: "ingreso", monto: 10.5, motivo: "Hielo" }).success).toBe(false);
  });

  it("el cierre pide lo contado de cada medio", () => {
    expect(esquemaCierreTurno.safeParse({ contado: { efectivo: 7_500, yape: 0, plin: 0 } }).success).toBe(true);
    expect(esquemaCierreTurno.safeParse({ contado: { efectivo: -1, yape: 0, plin: 0 } }).success).toBe(false);
  });

  it("valida DNI, RUC y celular del cliente de mostrador", () => {
    expect(esquemaNuevoClienteMostrador.safeParse({ dni: "12345678", nombre: "Ana Pérez", celular: "987654321", correo: "" }).data?.correo).toBeNull();
    expect(esquemaNuevoClienteMostrador.safeParse({ dni: "1234567", nombre: "Ana", celular: "987654321" }).success).toBe(false);
    expect(esquemaNuevoClienteMostrador.safeParse({ dni: "12345678", nombre: "Ana", celular: "887654321" }).success).toBe(false);
    expect(esquemaDocumentoComprobante.safeParse({ tipo: "ruc", numero: "20123456789", nombre: "Canchas SAC" }).success).toBe(true);
    expect(esquemaDocumentoComprobante.safeParse({ tipo: "ruc", numero: "30123456789", nombre: "Canchas SAC" }).success).toBe(false);
  });

  it("una entrada de mercadería suma; un ajuste puede restar", () => {
    expect(esquemaNuevoMovimientoInventario.safeParse({ tipo: "entrada", cantidad: 12, motivo: "Compra" }).success).toBe(true);
    expect(esquemaNuevoMovimientoInventario.safeParse({ tipo: "entrada", cantidad: -1, motivo: "Compra" }).success).toBe(false);
    expect(esquemaNuevoMovimientoInventario.safeParse({ tipo: "ajuste", cantidad: -1, motivo: "Rotura" }).success).toBe(true);
    expect(esquemaNuevoMovimientoInventario.safeParse({ tipo: "ajuste", cantidad: 0, motivo: "Rotura" }).success).toBe(false);
  });

  it("una venta no repite productos ni va vacía", () => {
    const id = crypto.randomUUID();
    const producto = crypto.randomUUID();
    expect(esquemaNuevaVenta.safeParse({ id, lineas: [{ productoId: producto, cantidad: 2 }], medio: "efectivo", recibido: 1_000 }).success).toBe(true);
    expect(esquemaNuevaVenta.safeParse({ id, lineas: [], medio: "efectivo" }).success).toBe(false);
    expect(esquemaNuevaVenta.safeParse({ id, lineas: [{ productoId: producto, cantidad: 1 }, { productoId: producto, cantidad: 1 }], medio: "yape" }).success).toBe(false);
  });
});
