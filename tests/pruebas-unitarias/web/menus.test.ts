import { describe, expect, it } from "vitest";
import { destinoActivo, MENUS, ROLES, type Rol } from "../../../apps/web/src/config/menus";

const nombresDe = (rol: Rol) => MENUS[rol].grupos.flatMap((grupo) => grupo.opciones.map((opcion) => opcion.nombre));

describe("menús por rol", () => {
  it("define los 5 roles", () => {
    expect(Object.keys(MENUS).sort()).toEqual([...ROLES].sort());
  });

  it.each(ROLES)("%s tiene opciones y destinos sin repetir", (rol) => {
    const destinos = MENUS[rol].grupos.flatMap((grupo) => grupo.opciones.map((opcion) => opcion.destino));

    expect(destinos.length).toBeGreaterThan(0);
    expect(new Set(destinos).size).toBe(destinos.length);
  });

  it("la caja y la venta son del cajero y del admin; los productos, solo del admin (007 FR-001)", () => {
    for (const rol of ["cajero", "admin-empresa"] as const) {
      expect(nombresDe(rol)).toContain("Turno de caja");
      expect(nombresDe(rol)).toContain("Tienda");
    }
    expect(nombresDe("cajero")).not.toContain("Productos");
    expect(nombresDe("admin-empresa")).toContain("Productos");
    expect(nombresDe("admin-empresa")).toContain("Cierres de caja");
    // El garitero abre su propio turno solo para cobrar la cochera (008 FR-028), sin tienda ni productos.
    expect(nombresDe("garitero")).toContain("Turno de caja");
    expect(nombresDe("garitero")).not.toContain("Tienda");
    expect(nombresDe("garitero")).not.toContain("Productos");
  });
});

describe("opción activa", () => {
  it("elige la opción más específica", () => {
    expect(destinoActivo(MENUS["admin-global"], "/empresas/nueva")?.nombre).toBe("Empresas");
    expect(destinoActivo(MENUS["admin-global"], "/")?.nombre).toBe("Panel global");
    expect(destinoActivo(MENUS["admin-empresa"], "/panel/eventos/solicitudes")?.nombre).toBe("Solicitudes");
  });

  it("no marca nada si la ruta no está en el menú", () => {
    expect(destinoActivo(MENUS["admin-global"], "/otra")).toBeUndefined();
  });

  it("el inicio de cada panel solo cuenta en su ruta exacta: no abre pantallas de otro rol", () => {
    expect(destinoActivo(MENUS.cajero, "/panel")?.nombre).toBe("Inicio");
    expect(destinoActivo(MENUS.cajero, "/panel/personal")).toBeUndefined();
    expect(destinoActivo(MENUS.garitero, "/panel/tienda")).toBeUndefined();
    expect(destinoActivo(MENUS.cliente, "/cuenta")?.nombre).toBe("Mi resumen");
    expect(destinoActivo(MENUS.cliente, "/cuenta/reservas/123")?.nombre).toBe("Mis reservas");
  });
});
