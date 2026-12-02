import { contrasteConBlanco, esquemaCrearEmpresa, esquemaSubdominio, extraerSubdominio } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";

describe("subdominio (RF-AG-02)", () => {
  it.each(["abc", "canchas-lima", "complejo1"])("acepta %s", (valor) => {
    expect(esquemaSubdominio.safeParse(valor).success).toBe(true);
  });

  it.each(["ab", "Canchas", "con espacio", "-abc", "abc-", "www", "admin", "api", "app", "a".repeat(31)])("rechaza %s", (valor) => {
    expect(esquemaSubdominio.safeParse(valor).success).toBe(false);
  });
});

describe("lectura del subdominio", () => {
  it.each([
    ["canchaslima.localhost:3000", "canchaslima"],
    ["admin.localhost", "admin"],
    ["canchaslima.pichangaflow.online", "canchaslima"],
    ["CANCHAS.pichangaflow.online", "canchas"],
  ])("%s da %s", (host, esperado) => {
    expect(extraerSubdominio(host)).toBe(esperado);
  });

  it.each(["localhost:3000", "pichangaflow.online", "127.0.0.1:8787", "a.b.localhost", "otra.com"])("%s no tiene subdominio", (host) => {
    expect(extraerSubdominio(host)).toBeNull();
  });
});

describe("datos de empresa", () => {
  const datos = {
    nombre: "Canchas Lima",
    ruc: "20123456789",
    subdominio: "canchaslima",
    planId: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11",
  };

  it("acepta datos válidos", () => {
    expect(esquemaCrearEmpresa.safeParse(datos).success).toBe(true);
  });

  it("rechaza un RUC sin 11 dígitos", () => {
    expect(esquemaCrearEmpresa.safeParse({ ...datos, ruc: "123" }).success).toBe(false);
  });

  it("rechaza un color con poco contraste", () => {
    expect(esquemaCrearEmpresa.safeParse({ ...datos, colorMarca: "#ffee88" }).success).toBe(false);
    expect(esquemaCrearEmpresa.safeParse({ ...datos, colorMarca: "#00875a" }).success).toBe(true);
  });

  it("calcula el contraste con blanco", () => {
    expect(contrasteConBlanco("#000000")).toBeCloseTo(21, 0);
    expect(contrasteConBlanco("#ffffff")).toBeCloseTo(1, 0);
  });
});
