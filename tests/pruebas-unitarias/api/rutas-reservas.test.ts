import { describe, expect, it } from "vitest";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { usuarioDePrueba } from "./dobles";
import { PNG, preparar } from "./escenario-reservas";

/**
 * Cada rol contra cada ruta nueva de reservas y pagos (T031, SC-006).
 * Ana es la dueña de la reserva; Beto es otro cliente del mismo complejo.
 */
async function crearEntorno() {
  const base = await preparar();
  base.reloj.ahora = new Date();

  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  const duenio = usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave" });
  base.usuarios.push(garitero, duenio);
  await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
  await base.deps.membresias.guardar({ usuarioId: duenio.id, empresaId: base.empresa.id, rol: "admin_empresa" });

  const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });

  const ingresar = async (correo: string) => {
    const respuesta = await app.request("/api/acceso/ingresar", {
      method: "POST",
      headers: { host: "canchas.localhost", "content-type": "application/json" },
      body: JSON.stringify({ correo, clave: "clave" }),
    });
    return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
  };

  const pedir = (ruta: string, cookie: string, method = "GET", body?: BodyInit, tipo = "application/json") =>
    app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": tipo }, body });

  const cookies = {
    visitante: "",
    ana: await ingresar(base.ana.correo),
    beto: await ingresar(base.beto.correo),
    cajero: await ingresar(base.cajero.correo),
    garitero: await ingresar(garitero.correo),
    admin: await ingresar(duenio.correo),
  };

  // Ana separa un turno de mañana y sube su captura: queda por verificar.
  const manana = new Date(Date.now() + 24 * 60 * 60 * 1000 - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const creada = await pedir("/api/reservas", cookies.ana, "POST", JSON.stringify({ canchaId: base.cancha.id, inicio: `${manana}T19:00:00-05:00`, turnos: 1 }));
  const { id } = (await creada.json()) as { id: string };
  await pedir(`/api/reservas/${id}/captura?medio=yape`, cookies.ana, "PUT", PNG, "image/png");

  /** Estado de respuesta de cada rol para una misma petición. */
  const estados = async (ruta: string, method = "GET", cuerpo?: object) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(cookies).map(async ([rol, cookie]) => [rol, (await pedir(ruta, cookie, method, cuerpo ? JSON.stringify(cuerpo) : undefined)).status] as const),
      ),
    );

  return { ...base, id, manana, cookies, pedir, estados };
}

describe("cada rol contra cada ruta de reservas y pagos (T031, SC-006)", () => {
  it("mis reservas son solo del cliente", async () => {
    const { estados } = await crearEntorno();
    expect(await estados("/api/reservas/mias")).toEqual({ visitante: 401, ana: 200, beto: 200, cajero: 403, garitero: 403, admin: 403 });
  });

  it("una reserva la ven su dueño, el cajero y el admin; a los demás no les existe", async () => {
    const { estados, id } = await crearEntorno();
    expect(await estados(`/api/reservas/${id}`)).toEqual({ visitante: 401, ana: 200, beto: 404, cajero: 200, garitero: 404, admin: 200 });
  });

  it("la captura de otro nunca se ve: ni otro cliente ni el garitero (SC-006)", async () => {
    const { estados, id } = await crearEntorno();
    expect(await estados(`/api/reservas/${id}/captura`)).toEqual({ visitante: 401, ana: 200, beto: 404, cajero: 200, garitero: 404, admin: 200 });
  });

  it("nadie sube una captura a una reserva ajena", async () => {
    const { cookies, pedir, id } = await crearEntorno();
    for (const cookie of [cookies.beto, cookies.garitero]) {
      expect((await pedir(`/api/reservas/${id}/captura?medio=yape`, cookie, "PUT", PNG, "image/png")).status).toBe(404);
    }
  });

  it("cancelar y reprogramar: solo el cliente, y solo lo suyo", async () => {
    const { estados, id, manana, cancha } = await crearEntorno();
    const otroTurno = { canchaId: cancha.id, inicio: `${manana}T21:00:00-05:00` };

    const reprogramar = await estados(`/api/reservas/${id}/reprogramar`, "POST", otroTurno);
    expect(reprogramar).toMatchObject({ visitante: 401, beto: 404, cajero: 403, garitero: 403, admin: 403 });

    const cancelar = await estados(`/api/reservas/${id}/cancelar`, "POST");
    expect(cancelar).toMatchObject({ visitante: 401, beto: 404, cajero: 403, garitero: 403, admin: 403 });
  });

  it("los pagos por verificar los ven y deciden el cajero y el admin", async () => {
    const { estados, pedir, cookies, id } = await crearEntorno();

    expect(await estados("/api/pagos/por-verificar")).toEqual({ visitante: 401, ana: 403, beto: 403, cajero: 200, garitero: 403, admin: 200 });

    const rechazo = { motivo: "El monto no coincide" };
    for (const cookie of [cookies.visitante, cookies.ana, cookies.garitero]) {
      expect([401, 403]).toContain((await pedir(`/api/pagos/${id}/confirmar`, cookie, "POST")).status);
      expect([401, 403]).toContain((await pedir(`/api/pagos/${id}/rechazar`, cookie, "POST", JSON.stringify(rechazo))).status);
    }

    expect((await pedir(`/api/pagos/${id}/confirmar`, cookies.admin, "POST")).status).toBe(200);
    // Ya decidido: el cajero no lo vuelve a decidir.
    expect((await pedir(`/api/pagos/${id}/rechazar`, cookies.cajero, "POST", JSON.stringify(rechazo))).status).toBe(409);
  });

  it("la agenda del día es de todo el personal, no de los clientes", async () => {
    const { estados, manana } = await crearEntorno();
    expect(await estados(`/api/agenda?fecha=${manana}`)).toEqual({ visitante: 401, ana: 403, beto: 403, cajero: 200, garitero: 200, admin: 200 });
  });
});
