import { describe, expect, it } from "vitest";
import { diasEntre, inicioDePeriodo, periodosDelRango, porcentaje, textoDeAccion, validarRango } from "../../../apps/api/src/domain/reportes/reportes";

describe("rango de un reporte (FR-015)", () => {
  it("cuenta ambos días y acepta hasta 366", () => {
    expect(diasEntre("2030-01-01", "2030-01-01")).toBe(1);
    expect(diasEntre("2028-01-01", "2028-12-31")).toBe(366);
    expect(() => validarRango("2028-01-01", "2028-12-31")).not.toThrow();
  });

  it("rechaza el inicio después del fin y más de 366 días", () => {
    expect(() => validarRango("2030-01-02", "2030-01-01")).toThrow("posterior");
    expect(() => validarRango("2030-01-01", "2031-01-02")).toThrow("366 días o menos");
  });
});

describe("periodos", () => {
  it("la semana empieza el lunes y el mes el día 1", () => {
    expect(inicioDePeriodo("2030-01-06", "semana")).toBe("2029-12-31"); // domingo → lunes anterior
    expect(inicioDePeriodo("2029-12-31", "semana")).toBe("2029-12-31");
    expect(inicioDePeriodo("2030-02-17", "mes")).toBe("2030-02-01");
    expect(inicioDePeriodo("2030-02-17", "dia")).toBe("2030-02-17");
  });

  it("incluye todos los periodos del rango, también los que no tendrán datos", () => {
    expect(periodosDelRango("2030-01-30", "2030-02-02", "dia")).toEqual(["2030-01-30", "2030-01-31", "2030-02-01", "2030-02-02"]);
    expect(periodosDelRango("2030-01-01", "2030-01-20", "semana")).toEqual(["2029-12-31", "2030-01-07", "2030-01-14"]);
    expect(periodosDelRango("2029-11-15", "2030-02-01", "mes")).toEqual(["2029-11-01", "2029-12-01", "2030-01-01", "2030-02-01"]);
  });
});

describe("ocupación y auditoría", () => {
  it("el porcentaje no divide entre cero ni pasa de 100", () => {
    expect(porcentaje(2, 15)).toBe(13);
    expect(porcentaje(3, 0)).toBe(0);
    expect(porcentaje(20, 15)).toBe(100);
  });

  it("cada acción se lee en palabras claras; una desconocida se muestra tal cual", () => {
    expect(textoDeAccion("pago.rechazar")).toBe("Rechazó un pago");
    expect(textoDeAccion("venta.anular")).toBe("Anuló una venta");
    expect(textoDeAccion("algo.nuevo")).toBe("algo.nuevo");
  });
});
