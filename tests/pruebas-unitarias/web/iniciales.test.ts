import { describe, expect, it } from "vitest";
import { inicialesDe } from "../../../apps/web/src/lib/iniciales";

describe("iniciales de la empresa", () => {
  it.each([
    ["Canchas Lima", "CL"],
    ["mundialito", "MU"],
    ["  Complejo   Deportivo Sur ", "CD"],
    ["X", "X"],
  ])("%s da %s", (nombre, esperado) => {
    expect(inicialesDe(nombre)).toBe(esperado);
  });
});
