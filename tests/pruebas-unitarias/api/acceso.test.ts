import { describe, expect, it } from "vitest";
import { iniciarSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/iniciar-sesion";
import { cerrarSesion, exigirAdminGlobal } from "../../../apps/api/src/application/casos-de-uso/acceso/sesion";
import { ADMIN, crearDobles } from "./dobles";

const correctos = { correo: ADMIN.correo, clave: "clave-correcta", ip: "1.1.1.1" };

describe("iniciar sesión", () => {
  it("entrega un token con los datos correctos y deja auditoría", async () => {
    const { deps, auditoria } = crearDobles();

    const resultado = await iniciarSesion(correctos, deps);

    expect(resultado.token).toBe("token-de-prueba");
    expect(resultado.usuario).toEqual({ nombre: ADMIN.nombre, correo: ADMIN.correo });
    expect(auditoria).toEqual([{ accion: "ingreso" }]);
  });

  it("da el mismo error con clave errada y con correo inexistente", async () => {
    const { deps } = crearDobles();

    await expect(iniciarSesion({ ...correctos, clave: "mala" }, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
    await expect(iniciarSesion({ ...correctos, correo: "nadie@ejemplo.pe" }, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
  });

  it("rechaza a quien no es Admin Global", async () => {
    const usuario = { ...ADMIN, esAdminGlobal: false };
    const { deps } = crearDobles({ usuarios: [usuario] });

    await expect(iniciarSesion(correctos, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
  });

  it("bloquea tras 5 intentos fallidos, aunque la clave sea correcta", async () => {
    const { deps } = crearDobles();

    for (let i = 0; i < 5; i += 1) {
      await iniciarSesion({ ...correctos, clave: "mala" }, deps).catch(() => {});
    }

    await expect(iniciarSesion(correctos, deps)).rejects.toMatchObject({ codigo: "acceso_bloqueado" });
  });

  it("limpia los intentos al ingresar bien", async () => {
    const { deps, intentos } = crearDobles();

    await iniciarSesion({ ...correctos, clave: "mala" }, deps).catch(() => {});
    await iniciarSesion(correctos, deps);

    expect(intentos).toEqual([]);
  });
});

describe("sesión", () => {
  it("reconoce una sesión vigente", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps);

    await expect(exigirAdminGlobal(token, deps)).resolves.toMatchObject({ correo: ADMIN.correo });
  });

  it("rechaza una sesión vencida", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps, new Date("2026-11-05T00:00:00Z"));

    await expect(exigirAdminGlobal(token, deps, new Date("2026-11-05T13:00:00Z"))).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("rechaza la falta de token", async () => {
    const { deps } = crearDobles();

    await expect(exigirAdminGlobal(undefined, deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("deja de funcionar al cerrar sesión", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps);

    await cerrarSesion(token, deps);

    await expect(exigirAdminGlobal(token, deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });
});
