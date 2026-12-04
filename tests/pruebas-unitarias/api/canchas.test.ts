import { esquemaDatosCancha, esquemaListaCanchas, esquemaPlano, type DatosCancha } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import {
  agregarFotoCancha,
  cambiarEstadoCancha,
  crearCancha,
  editarCancha,
  guardarPlano,
  listarCanchas,
  quitarFotoCancha,
} from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { ocupaCupo, posicionInicial, validarCambioDeEstado } from "../../../apps/api/src/domain/complejo/cancha";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

const datos = (nombre: string, extra: Partial<DatosCancha> = {}): DatosCancha => ({
  nombre,
  deporte: "futbol",
  superficie: "grass_sintetico",
  techada: false,
  capacidad: 14,
  ...extra,
});

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  return { ...dobles, empresa, contexto };
}

describe("reglas de la cancha", () => {
  it("permite solo los cambios de estado previstos", () => {
    expect(() => validarCambioDeEstado("activa", "mantenimiento")).not.toThrow();
    expect(() => validarCambioDeEstado("mantenimiento", "activa")).not.toThrow();
    expect(() => validarCambioDeEstado("inactiva", "activa")).not.toThrow();
    expect(() => validarCambioDeEstado("inactiva", "mantenimiento")).toThrow(expect.objectContaining({ codigo: "transicion_invalida" }));
    expect(() => validarCambioDeEstado("activa", "activa")).toThrow();
  });

  it("las desactivadas no ocupan cupo", () => {
    expect([ocupaCupo("activa"), ocupaCupo("mantenimiento"), ocupaCupo("inactiva")]).toEqual([true, true, false]);
  });

  it("las canchas nuevas aparecen en cuadrícula, sin encimarse y dentro del plano", () => {
    const posiciones = Array.from({ length: 8 }, (_, indice) => posicionInicial(indice));
    expect(new Set(posiciones.map(({ x, y }) => `${x},${y}`)).size).toBe(8);
    expect(posiciones.every(({ x, y }) => x > 0 && x < 100 && y > 0 && y < 100)).toBe(true);
  });

  it("valida los datos y el plano", () => {
    expect(esquemaDatosCancha.safeParse(datos("C")).success).toBe(false);
    expect(esquemaDatosCancha.safeParse({ ...datos("Cancha 1"), capacidad: "1" }).success).toBe(false);
    expect(esquemaDatosCancha.parse({ ...datos("Cancha 1"), capacidad: "10" }).capacidad).toBe(10);
    expect(esquemaPlano.safeParse({ canchas: [{ id: crypto.randomUUID(), x: 50, y: 50, giro: 45 }] }).success).toBe(false);
    expect(esquemaPlano.safeParse({ canchas: [{ id: crypto.randomUUID(), x: 120, y: 50, giro: 90 }] }).success).toBe(false);
  });
});

describe("gestionar canchas", () => {
  it("crea canchas hasta el límite del plan y lo audita", async () => {
    const { deps, empresa, contexto, complejoDe } = await preparar();

    for (const nombre of ["Uno", "Dos", "Tres"]) await crearCancha(datos(nombre), contexto, deps);

    await expect(crearCancha(datos("Cuatro"), contexto, deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });

    const lista = await listarCanchas(empresa, deps);
    expect(esquemaListaCanchas.safeParse(lista).success).toBe(true);
    expect(lista).toMatchObject({ maximo: 3, canchas: [{ nombre: "Uno", estado: "activa" }, { nombre: "Dos" }, { nombre: "Tres" }] });
    expect(complejoDe(empresa).datos.auditoria.filter((cambio) => cambio.accion === "cancha.crear")).toHaveLength(3);
  });

  it("no repite nombres, ni al crear ni al editar", async () => {
    const { deps, contexto } = await preparar();
    await crearCancha(datos("Principal"), contexto, deps);
    const otra = await crearCancha(datos("Secundaria"), contexto, deps);

    await expect(crearCancha(datos("principal"), contexto, deps)).rejects.toMatchObject({ codigo: "cancha_duplicada" });
    await expect(editarCancha(otra.id, datos("PRINCIPAL"), contexto, deps)).rejects.toMatchObject({ codigo: "cancha_duplicada" });
  });

  it("edita los datos y avisa si la cancha no existe", async () => {
    const { deps, empresa, contexto } = await preparar();
    const cancha = await crearCancha(datos("Uno"), contexto, deps);

    await editarCancha(cancha.id, datos("Uno techada", { techada: true, deporte: "futsal" }), contexto, deps);

    expect((await listarCanchas(empresa, deps)).canchas[0]).toMatchObject({ nombre: "Uno techada", techada: true, deporte: "futsal" });
    await expect(editarCancha(crypto.randomUUID(), datos("X1"), contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("desactivar libera el cupo y reactivar lo vuelve a exigir", async () => {
    const { deps, contexto } = await preparar();
    const [uno] = [await crearCancha(datos("Uno"), contexto, deps), await crearCancha(datos("Dos"), contexto, deps), await crearCancha(datos("Tres"), contexto, deps)];

    await cambiarEstadoCancha(uno.id, "inactiva", contexto, deps);
    await crearCancha(datos("Cuatro"), contexto, deps);

    await expect(cambiarEstadoCancha(uno.id, "activa", contexto, deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });
  });

  it("pone en mantenimiento y vuelve a activar", async () => {
    const { deps, empresa, contexto, cachePublica } = await preparar();
    const cancha = await crearCancha(datos("Uno"), contexto, deps);
    await cachePublica.guardar(empresa.id, { vieja: true });

    await cambiarEstadoCancha(cancha.id, "mantenimiento", contexto, deps);
    expect((await listarCanchas(empresa, deps)).canchas[0]?.estado).toBe("mantenimiento");
    expect(await cachePublica.leer(empresa.id)).toBeNull();

    await cambiarEstadoCancha(cancha.id, "activa", contexto, deps);
    await expect(cambiarEstadoCancha(cancha.id, "activa", contexto, deps)).rejects.toMatchObject({ codigo: "transicion_invalida" });
  });

  it("guarda el plano solo con canchas propias", async () => {
    const { deps, empresa, contexto } = await preparar();
    const cancha = await crearCancha(datos("Uno"), contexto, deps);

    await guardarPlano([{ id: cancha.id, x: 70, y: 40, giro: 90 }], contexto, deps);
    expect((await listarCanchas(empresa, deps)).canchas[0]?.plano).toEqual({ x: 70, y: 40, giro: 90 });

    await expect(guardarPlano([{ id: crypto.randomUUID(), x: 1, y: 1, giro: 0 }], contexto, deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });

  it("acepta hasta 4 fotos por cancha y las quita del almacén", async () => {
    const { deps, contexto, archivos } = await preparar();
    const cancha = await crearCancha(datos("Uno"), contexto, deps);
    const fotos = [];

    for (let i = 0; i < 4; i += 1) fotos.push(await agregarFotoCancha(cancha.id, WEBP, contexto, deps));

    await expect(agregarFotoCancha(cancha.id, WEBP, contexto, deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });
    expect(fotos[0]?.url).toMatch(/\/canchas\/.+\.webp$/);

    await quitarFotoCancha(cancha.id, fotos[0]?.id ?? "", contexto, deps);
    expect(archivos.archivos.size).toBe(3);
    await expect(quitarFotoCancha(cancha.id, fotos[0]?.id ?? "", contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas de canchas (cada rol contra cada ruta)", () => {
  async function crearEntorno() {
    const cuentas = {
      admin_empresa: usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave" }),
      cajero: usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" }),
      garitero: usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" }),
      cliente: usuarioDePrueba("jugador@ejemplo.pe", { hashClave: "hash:clave" }),
    };
    const dobles = crearDobles({ usuarios: [ADMIN, ...Object.values(cuentas)] });
    const empresa = await dobles.empresaActiva("canchas");
    for (const rol of ["admin_empresa", "cajero", "garitero"] as const) {
      await dobles.deps.membresias.guardar({ usuarioId: cuentas[rol].id, empresaId: empresa.id, rol });
    }

    const app = crearApp({
      verificadorPara: () => ({ estaDisponible: async () => true }),
      abrirDependencias: () => dobles.deps,
      confiaHostReenviado: () => false,
    });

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

    return { ...dobles, cuentas, ingresar, pedir };
  }

  it.each(["cajero", "garitero"] as const)("%s ve las canchas pero no las cambia", async (rol) => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas[rol].correo);
    const id = crypto.randomUUID();

    expect((await pedir("/api/canchas", cookie)).status).toBe(200);
    expect((await pedir("/api/canchas", cookie, "POST", JSON.stringify(datos("Uno")))).status).toBe(403);
    expect((await pedir(`/api/canchas/${id}`, cookie, "PUT", JSON.stringify(datos("Uno")))).status).toBe(403);
    expect((await pedir(`/api/canchas/${id}/estado`, cookie, "POST", JSON.stringify({ estado: "inactiva" }))).status).toBe(403);
    expect((await pedir("/api/canchas/plano", cookie, "PUT", JSON.stringify({ canchas: [] }))).status).toBe(403);
    expect((await pedir(`/api/canchas/${id}/fotos`, cookie, "POST", WEBP, "image/webp")).status).toBe(403);
  });

  it("un cliente ni las ve por esta ruta, y sin sesión pide ingresar", async () => {
    const { cuentas, ingresar, pedir } = await crearEntorno();

    expect((await pedir("/api/canchas", await ingresar(cuentas.cliente.correo))).status).toBe(403);
    expect((await pedir("/api/canchas", "")).status).toBe(401);
  });

  it("el admin crea, edita, mueve, cambia de estado y sube fotos", async () => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    const creada = await pedir("/api/canchas", cookie, "POST", JSON.stringify(datos("Uno")));
    expect(creada.status).toBe(201);
    const { id } = (await creada.json()) as { id: string };

    expect((await pedir("/api/canchas", cookie, "POST", JSON.stringify(datos("uno")))).status).toBe(409);
    expect((await pedir(`/api/canchas/${id}`, cookie, "PUT", JSON.stringify(datos("Uno", { capacidad: 10 })))).status).toBe(204);
    expect((await pedir("/api/canchas/plano", cookie, "PUT", JSON.stringify({ canchas: [{ id, x: 30, y: 60, giro: 270 }] }))).status).toBe(204);
    expect((await pedir(`/api/canchas/${id}/estado`, cookie, "POST", JSON.stringify({ estado: "mantenimiento" }))).status).toBe(204);

    const foto = await pedir(`/api/canchas/${id}/fotos`, cookie, "POST", WEBP, "image/webp");
    expect(foto.status).toBe(201);
    const { id: fotoId } = (await foto.json()) as { id: string };
    expect((await pedir(`/api/canchas/${id}/fotos/${fotoId}`, cookie, "DELETE")).status).toBe(204);

    const lista = await (await pedir("/api/canchas", cookie)).json();
    expect(lista).toMatchObject({ maximo: 3, canchas: [{ id, capacidad: 10, estado: "mantenimiento", plano: { x: 30, y: 60, giro: 270 }, fotos: [] }] });
  });

  it("responde 422 con datos inválidos y 404 si la cancha no existe", async () => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    expect((await pedir("/api/canchas", cookie, "POST", JSON.stringify({ ...datos("Uno"), deporte: "ajedrez" }))).status).toBe(422);
    expect((await pedir(`/api/canchas/${crypto.randomUUID()}/estado`, cookie, "POST", JSON.stringify({ estado: "inactiva" }))).status).toBe(404);
    expect((await pedir("/api/canchas/no-es-un-id/fotos", cookie, "POST", WEBP, "image/webp")).status).toBe(422);
  });
});
