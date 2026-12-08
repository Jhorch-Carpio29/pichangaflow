import { describe, expect, it } from "vitest";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { usuarioDePrueba } from "./dobles";
import { PNG, preparar } from "./escenario-reservas";

/**
 * Cada rol contra cada ruta nueva de caja y tienda (T033, SC-006): el visitante recibe 401, quien no tiene
 * permiso 403, y quien sí lo tiene pasa el control de acceso (luego responde según las reglas: 200, 404, 409…).
 */

type Rol = "visitante" | "cliente" | "garitero" | "cajero" | "admin";
const CAJA: Rol[] = ["cajero", "admin"];
const ADMIN: Rol[] = ["admin"];
const NADIE = "00000000-0000-4000-8000-000000000000";
const PRODUCTO = { nombre: "Agua 625 ml", categoria: "bebidas", codigo: "AGUA-1", precio: 200, costo: 100, stockMinimo: 2 };

type Caso = { metodo: string; ruta: string; cuerpo?: object | Uint8Array; permitidos: Rol[] };

async function crearEntorno() {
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

const CASOS: Caso[] = [
  // Turno de caja
  { metodo: "GET", ruta: "/api/caja/turno", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/caja/turno", cuerpo: { inicial: 0 }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/caja/turno/movimientos", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/caja/turno/movimientos", cuerpo: { tipo: "ingreso", monto: 100, motivo: "Sencillo" }, permitidos: CAJA },
  { metodo: "POST", ruta: "/api/caja/turno/cerrar", cuerpo: { contado: { efectivo: 0, yape: 0, plin: 0 } }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/caja/turnos", permitidos: CAJA },
  { metodo: "GET", ruta: `/api/caja/turnos/${NADIE}`, permitidos: CAJA },
  // Mostrador, devoluciones e inasistencia
  { metodo: "GET", ruta: "/api/clientes-mostrador?dni=45678912", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/clientes-mostrador", cuerpo: { dni: "45678912", nombre: "Luis Quispe", celular: "987111222" }, permitidos: CAJA },
  {
    metodo: "POST",
    ruta: "/api/reservas/mostrador",
    cuerpo: { id: crypto.randomUUID(), canchaId: NADIE, inicio: "2030-01-07T19:00:00-05:00", turnos: 1, clienteId: NADIE, medio: "efectivo" },
    permitidos: CAJA,
  },
  { metodo: "POST", ruta: `/api/reservas/${NADIE}/inasistencia`, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/devoluciones?estado=pendiente", permitidos: CAJA },
  { metodo: "POST", ruta: `/api/devoluciones/${NADIE}/hecha`, cuerpo: { medio: "yape" }, permitidos: CAJA },
  // Comprobantes
  { metodo: "POST", ruta: "/api/comprobantes", cuerpo: { reservaId: NADIE }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/comprobantes/1", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/comprobantes/1/enviar", cuerpo: { correo: "luis@ejemplo.pe" }, permitidos: CAJA },
  // Productos e inventario
  { metodo: "GET", ruta: "/api/productos", permitidos: CAJA },
  { metodo: "GET", ruta: "/api/productos/codigo/AGUA-1", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/productos", cuerpo: { ...PRODUCTO, stockInicial: 5 }, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}`, cuerpo: PRODUCTO, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}/estado`, cuerpo: { activo: false }, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}/foto`, cuerpo: PNG, permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/inventario", permitidos: ADMIN },
  { metodo: "POST", ruta: `/api/productos/${NADIE}/movimientos`, cuerpo: { tipo: "entrada", cantidad: 5, motivo: "Compra" }, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/productos/${NADIE}/movimientos`, permitidos: ADMIN },
  // Ventas
  { metodo: "POST", ruta: "/api/ventas", cuerpo: { id: crypto.randomUUID(), lineas: [{ productoId: NADIE, cantidad: 1 }], medio: "yape" }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/ventas", permitidos: CAJA },
  { metodo: "POST", ruta: `/api/ventas/${NADIE}/anular`, cuerpo: { motivo: "Error de cobro" }, permitidos: ADMIN },
];

describe("cada rol contra cada ruta de caja y tienda (T033, SC-006)", () => {
  it.each(CASOS.map((caso) => [`${caso.metodo} ${caso.ruta}`, caso] as const))("%s", async (_nombre, caso) => {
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
