import { describe, expect, it } from "vitest";
import { iniciarSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/iniciar-sesion";
import { exigirRol, obtenerSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/sesion";
import { duracionSesion, rolEn } from "../../../apps/api/src/domain/acceso/reglas";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const persona = usuarioDePrueba("cajero@ejemplo.pe", { hashClave: "hash:clave-cajero" });

describe("rol según la dirección", () => {
  it("el Admin Global solo existe en admin", () => {
    expect(rolEn(ADMIN, "admin", null)).toBe("admin_global");
    expect(rolEn(ADMIN, "canchas", null)).toBe("cliente");
    expect(rolEn(persona, "admin", null)).toBeNull();
  });

  it("la membresía activa da el rol de personal", () => {
    expect(rolEn(persona, "canchas", { rol: "cajero", activa: true })).toBe("cajero");
    expect(rolEn(persona, "canchas", { rol: "cajero", activa: false })).toBe("cliente");
  });

  it("no hay rol sin subdominio", () => {
    expect(rolEn(persona, null, null)).toBeNull();
  });

  it("las sesiones del cliente duran 30 días y las demás 12 horas", () => {
    expect(duracionSesion("cliente")).toBe(30 * 24 * 60 * 60 * 1_000);
    expect(duracionSesion("cajero")).toBe(12 * 60 * 60 * 1_000);
  });
});

describe("ingreso en un complejo", () => {
  async function preparar() {
    const dobles = crearDobles({ usuarios: [ADMIN, persona] });
    const canchas = await dobles.empresaActiva("canchas");
    const otra = await dobles.empresaActiva("otra");
    await dobles.deps.membresias.guardar({ usuarioId: persona.id, empresaId: canchas.id, rol: "cajero" });
    return { ...dobles, canchas, otra };
  }

  const ingresar = (deps: Parameters<typeof iniciarSesion>[1], subdominio: string) =>
    iniciarSesion({ correo: persona.correo, clave: "clave-cajero", ip: "1.1.1.1", subdominio }, deps);

  it("el cajero entra con su rol en su complejo", async () => {
    const { deps } = await preparar();

    expect((await ingresar(deps, "canchas")).usuario.rol).toBe("cajero");
  });

  it("en otro complejo es solo cliente", async () => {
    const { deps } = await preparar();

    expect((await ingresar(deps, "otra")).usuario.rol).toBe("cliente");
  });

  it("pierde el rol al ser desactivado, aunque su sesión siga abierta", async () => {
    const { deps, canchas } = await preparar();
    const { token } = await ingresar(deps, "canchas");

    await deps.membresias.cambiarActiva(persona.id, canchas.id, false);

    await expect(obtenerSesion(token, "canchas", deps)).resolves.toMatchObject({ rol: "cliente" });
  });

  it("no entra si la empresa está suspendida", async () => {
    const { deps, canchas } = await preparar();
    await deps.empresas.cambiarEstado(canchas.id, "suspendida");

    await expect(ingresar(deps, "canchas")).rejects.toMatchObject({ codigo: "empresa_suspendida" });
  });

  it("la sesión de un complejo no sirve en otro", async () => {
    const { deps } = await preparar();
    const { token } = await ingresar(deps, "canchas");

    await expect(obtenerSesion(token, "otra", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("exige el rol permitido", async () => {
    const { deps } = await preparar();
    const { token } = await ingresar(deps, "canchas");
    const sesion = await obtenerSesion(token, "canchas", deps);

    expect(() => exigirRol(sesion, ["cajero"])).not.toThrow();
    expect(() => exigirRol(sesion, ["admin_empresa"])).toThrow("No tienes permiso");
  });
});
