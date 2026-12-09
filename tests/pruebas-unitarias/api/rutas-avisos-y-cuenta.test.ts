import { describe, expect, it } from "vitest";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearEntorno, NADIE, probarMatriz, type Caso, type Rol } from "./matriz-rutas";

/** Cada rol contra las rutas de la campana y de la cuenta (T013, SC-006): toda persona con sesión, nadie más. */

const TODOS: Rol[] = ["cliente", "garitero", "cajero", "admin"];

const CASOS: Caso[] = [
  { metodo: "GET", ruta: "/api/avisos", permitidos: TODOS },
  { metodo: "GET", ruta: "/api/avisos/sin-leer", permitidos: TODOS },
  { metodo: "POST", ruta: "/api/avisos/1/leido", permitidos: TODOS },
  { metodo: "POST", ruta: "/api/avisos/leidos", permitidos: TODOS },
  { metodo: "GET", ruta: "/api/cuenta/perfil", permitidos: TODOS },
  { metodo: "PUT", ruta: "/api/cuenta/perfil", cuerpo: { nombre: "Ana Quispe", dni: "", celular: "987654321" }, permitidos: TODOS },
  { metodo: "GET", ruta: "/api/cuenta/historial", permitidos: TODOS },
  { metodo: "GET", ruta: "/api/cuenta/complejos", permitidos: TODOS },
  { metodo: "PUT", ruta: `/api/cuenta/favoritos/${NADIE}`, permitidos: TODOS },
  { metodo: "GET", ruta: "/api/cuenta/mis-datos", permitidos: TODOS },
];

probarMatriz("cada rol contra cada ruta de avisos y cuenta", CASOS);

describe("respuestas de la cuenta", () => {
  it("mis datos se descargan como archivo y no se guardan en caché", async () => {
    const { pedir, cookies } = await crearEntorno();
    const respuesta = await pedir({ metodo: "GET", ruta: "/api/cuenta/mis-datos", permitidos: [] }, cookies.cliente);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("content-disposition")).toContain("attachment");
    expect(respuesta.headers.get("cache-control")).toContain("no-store");
  });

  it("eliminar con reservas pendientes responde 409 con la lista", async () => {
    const base = await crearEntorno();
    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await separarTurnos({ canchaId: base.cancha.id, inicio: `${manana}T19:00:00-05:00`, turnos: 1 }, base.como(base.ana), base.deps);

    const respuesta = await base.pedir({ metodo: "POST", ruta: "/api/cuenta/eliminar", cuerpo: { clave: "clave" }, permitidos: [] }, base.cookies.cliente);
    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toMatchObject({ codigo: "tiene_pendientes", pendientes: [{ complejo: base.empresa.nombre }] });
  });
});
