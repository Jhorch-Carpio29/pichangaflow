import { describe, expect, it } from "vitest";
import { iniciarSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/iniciar-sesion";
import { cerrarSesion, cerrarTodasLasSesiones, obtenerSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/sesion";
import { ADMIN, crearDobles } from "./dobles";

const correctos = { correo: ADMIN.correo, clave: "clave-correcta", ip: "1.1.1.1", subdominio: "admin" };

describe("ingreso del Admin Global", () => {
  it("entrega un token con su rol y deja auditoría", async () => {
    const { deps, auditoria } = crearDobles();

    const resultado = await iniciarSesion(correctos, deps);

    expect(resultado.usuario).toEqual({ id: ADMIN.id, nombre: ADMIN.nombre, correo: ADMIN.correo, rol: "admin_global", correoConfirmado: true });
    expect(auditoria.map(({ accion }) => accion)).toEqual(["ingreso"]);
  });

  it("da el mismo error con clave errada y con correo inexistente", async () => {
    const { deps } = crearDobles();

    await expect(iniciarSesion({ ...correctos, clave: "mala" }, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
    await expect(iniciarSesion({ ...correctos, correo: "nadie@ejemplo.pe" }, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
  });

  it("rechaza a quien no es Admin Global en la dirección admin", async () => {
    const { deps } = crearDobles({ usuarios: [{ ...ADMIN, esAdminGlobal: false }] });

    await expect(iniciarSesion(correctos, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
  });

  it("no permite ingresar desde la dirección principal", async () => {
    const { deps } = crearDobles();

    await expect(iniciarSesion({ ...correctos, subdominio: null }, deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("bloquea tras 5 intentos fallidos, aunque la clave sea correcta", async () => {
    const { deps } = crearDobles();

    for (let i = 0; i < 5; i += 1) await iniciarSesion({ ...correctos, clave: "mala" }, deps).catch(() => {});

    await expect(iniciarSesion(correctos, deps)).rejects.toMatchObject({ codigo: "acceso_bloqueado" });
  });

  it("limpia los intentos al ingresar bien", async () => {
    const { deps, intentos } = crearDobles();

    await iniciarSesion({ ...correctos, clave: "mala" }, deps).catch(() => {});
    await iniciarSesion(correctos, deps);

    expect(intentos).toEqual([]);
  });

  it("rechaza una cuenta que aún no acepta su invitación", async () => {
    const { deps } = crearDobles({ usuarios: [{ ...ADMIN, hashClave: null }] });

    await expect(iniciarSesion(correctos, deps)).rejects.toMatchObject({ codigo: "credenciales_invalidas" });
  });
});

describe("sesión", () => {
  it("reconoce una sesión vigente en su dirección", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps);

    await expect(obtenerSesion(token, "admin", deps)).resolves.toMatchObject({ rol: "admin_global" });
  });

  it("no sirve en otra dirección", async () => {
    const { deps, empresaActiva } = crearDobles();
    await empresaActiva();
    const { token } = await iniciarSesion(correctos, deps);

    await expect(obtenerSesion(token, "canchas-lima", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("rechaza una sesión vencida a las 12 horas", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps, new Date("2026-11-05T00:00:00Z"));

    await expect(obtenerSesion(token, "admin", deps, new Date("2026-11-05T13:00:00Z"))).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("rechaza la falta de token", async () => {
    const { deps } = crearDobles();

    await expect(obtenerSesion(undefined, "admin", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("deja de funcionar al cerrar sesión", async () => {
    const { deps } = crearDobles();
    const { token } = await iniciarSesion(correctos, deps);

    await cerrarSesion(token, deps);

    await expect(obtenerSesion(token, "admin", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("cierra todas las sesiones del usuario", async () => {
    const { deps } = crearDobles();
    const primera = await iniciarSesion(correctos, deps);
    const segunda = await iniciarSesion(correctos, deps);

    await cerrarTodasLasSesiones(ADMIN.id, deps);

    await expect(obtenerSesion(primera.token, "admin", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
    await expect(obtenerSesion(segunda.token, "admin", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });
});
