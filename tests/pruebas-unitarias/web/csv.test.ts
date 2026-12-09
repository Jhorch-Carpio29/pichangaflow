import { describe, expect, it } from "vitest";
import { crearCsv, solesCsv } from "../../../apps/web/src/lib/csv";

describe("CSV para Excel (FR-008)", () => {
  it("lleva BOM, escapa comas, comillas y saltos, y deja los montos con 2 decimales", () => {
    const csv = crearCsv(
      [
        { titulo: "Cliente", valor: (fila: { nombre: string; monto: number; dni: string | null }) => fila.nombre },
        { titulo: "Monto (S/)", valor: (fila) => solesCsv(fila.monto) },
        { titulo: "DNI", valor: (fila) => fila.dni },
      ],
      [
        { nombre: 'Peña, "Toño"', monto: 12_345, dni: null },
        { nombre: "Ana\nTorres", monto: 50, dni: "45678912" },
      ],
    );
    expect(csv).toBe('\uFEFFCliente,Monto (S/),DNI\r\n"Peña, ""Toño""",123.45,\r\n"Ana\nTorres",0.50,45678912\r\n');
  });

  it("los montos negativos conservan el signo", () => {
    expect(solesCsv(-2_000)).toBe("-20.00");
  });
});
