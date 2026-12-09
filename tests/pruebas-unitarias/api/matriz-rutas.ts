import { describe, expect, it } from "vitest";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { usuarioDePrueba } from "./dobles";
import { preparar } from "./escenario-reservas";

/**
 * Cada rol contra cada ruta (SC-006): el visitante recibe 401, quien no tiene permiso 403, y quien sí lo
 * tiene pasa el control de acceso (luego responde según las reglas: 200, 404, 409…).
 */
export type Rol = "visitante" | "cliente" | "garitero" | "cajero" | "admin";
export type Caso = { metodo: string; ruta: string; cuerpo?: object | Uint8Array; permitidos: Rol[] };
export const NADIE = "00000000-0000-4000-8000-000000000000";

export async function crearEntorno() {
  const base = await preparar();
  base.reloj.ahora = new Date();
  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  const duenia = usuarioDePrueba("duena@ejemplo.pe", { hashClave: "hash:clave" });
  base.usuarios.push(garitero, duenia);
  await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
  await base.deps.membresias.guardar({ usuarioId: duenia.id, empresaId: base.empresa.id, rol: "admin_empresa" });

  const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
  const ingresar = async (correo: string) =>
    (
      await app.request("/api/acceso/ingresar", {
        method: "POST",
        headers: { host: "canchas.localhost", "content-type": "application/json" },
        body: JSON.stringify({ correo, clave: "clave" }),
      })
    ).headers
      .get("set-cookie")
      ?.split(";")[0] ?? "";

  const cookies: Record<Rol, string> = {
    visitante: "",
    cliente: await ingresar(base.ana.correo),
    garitero: await ingresar(garitero.correo),
    cajero: await ingresar(base.cajero.correo),
    admin: await ingresar(duenia.correo),
  };

  const pedir = ({ metodo, ruta, cuerpo }: Caso, cookie: string) => {
    const binario = cuerpo instanceof Uint8Array;
    return app.request(ruta, {
      method: metodo,
      headers: { host: "canchas.localhost", cookie, "content-type": binario ? "image/png" : "application/json" },
      body: cuerpo === undefined ? undefined : binario ? new Blob([cuerpo as Uint8Array<ArrayBuffer>]) : JSON.stringify(cuerpo),
    });
  };

  return { ...base, cookies, pedir };
}


export function probarMatriz(titulo: string, casos: Caso[]) {
  describe(titulo, () => {
    it.each(casos.map((caso) => [`${caso.metodo} ${caso.ruta}`, caso] as const))("%s", async (_nombre, caso) => {
      const { cookies, pedir } = await crearEntorno();

      const obtenidos: Partial<Record<Rol, number>> = {};
      for (const rol of Object.keys(cookies) as Rol[]) obtenidos[rol] = (await pedir(caso, cookies[rol])).status;

      for (const rol of Object.keys(cookies) as Rol[]) {
        const esperado = rol === "visitante" ? "401" : caso.permitidos.includes(rol) ? "pasa" : "403";
        const obtenido = obtenidos[rol] as number;
        const resultado = obtenido === 401 ? "401" : obtenido === 403 ? "403" : "pasa";
        expect(`${rol}: ${resultado} (${obtenido})`).toBe(`${rol}: ${esperado} (${obtenido})`);
      }
    });
  });
}
