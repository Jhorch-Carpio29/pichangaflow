import { esquemaComplejoPublico, type DatosCancha } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { cambiarEstadoCancha, crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { guardarTarifas } from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { cambiarColor, guardarPerfil } from "../../../apps/api/src/application/casos-de-uso/complejo/perfil";
import { cambiarQrMedioPago, guardarMedioPago, guardarPoliticas } from "../../../apps/api/src/application/casos-de-uso/complejo/politicas";
import { obtenerVistaPublica } from "../../../apps/api/src/application/casos-de-uso/complejo/publico";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles } from "./dobles";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };

const PERFIL = {
  nombre: "Canchas Lima",
  descripcion: "Grass sintético e iluminación LED",
  direccion: "Av. Los Héroes 123",
  latitud: -13.1588,
  longitud: -74.2232,
  telefono: null,
  whatsapp: "987654321",
  horarioAtencion: "8:00 a 23:00",
  servicios: ["cochera" as const],
};

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  const uno = await crearCancha(CANCHA, contexto, dobles.deps);
  const dos = await crearCancha({ ...CANCHA, nombre: "Dos" }, contexto, dobles.deps);
  const tres = await crearCancha({ ...CANCHA, nombre: "Tres" }, contexto, dobles.deps);
  await guardarPerfil(PERFIL, contexto, dobles.deps);
  return { ...dobles, empresa, contexto, uno, dos, tres };
}

describe("vista pública del complejo (RF-RES-12)", () => {
  it("muestra perfil, horario y canchas visibles con su precio desde", async () => {
    const { deps, empresa, contexto, uno, dos, tres } = await preparar();
    await guardarTarifas(uno.id, { tarifas: [{ dias: [1, 2], desde: "08:00", hasta: "18:00", precio: 6000 }, { dias: [1], desde: "18:00", hasta: "24:00", precio: 9000 }], precioFeriado: null }, contexto, deps);
    await cambiarEstadoCancha(dos.id, "mantenimiento", contexto, deps);
    await cambiarEstadoCancha(tres.id, "inactiva", contexto, deps);

    const vista = await obtenerVistaPublica(empresa, deps);

    expect(esquemaComplejoPublico.safeParse(vista).success).toBe(true);
    expect(vista).toMatchObject({ nombre: "Canchas Lima", whatsapp: "987654321", servicios: ["cochera"], horario: { duracionTurno: 60 } });
    expect(vista.canchas.map(({ nombre, estado, precioDesde }) => ({ nombre, estado, precioDesde }))).toEqual([
      { nombre: "Uno", estado: "activa", precioDesde: 6000 },
      { nombre: "Dos", estado: "mantenimiento", precioDesde: null },
    ]);
  });

  it("nunca incluye políticas, medios de pago, personal ni auditoría", async () => {
    const { deps, empresa, contexto } = await preparar();
    await guardarPoliticas({ separacionMin: 9, avisoPagoMin: 30, anticipacionMinHoras: 0, anticipacionMaxDias: 30, cancelacionHoras: 24, adelantoEventoPct: 50, plazoAdelantoDias: 3 }, contexto, deps);
    await cambiarQrMedioPago("yape", PNG, contexto, deps);
    await guardarMedioPago("yape", { numero: "912345678", titular: "Titular Secreto", activo: true }, contexto, deps);

    const texto = JSON.stringify(await obtenerVistaPublica(empresa, deps));

    for (const privado of ["separacionMin", "912345678", "Titular Secreto", "/pagos/", "auditoria", "correo", empresa.ruc, empresa.nombreBase]) {
      expect(texto).not.toContain(privado);
    }
  });

  it("la segunda visita sale de la copia guardada y un cambio del admin la renueva", async () => {
    const { deps, empresa, cachePublica } = await preparar();

    await obtenerVistaPublica(empresa, deps);
    expect(cachePublica.vistas.has(empresa.id)).toBe(true);

    deps.complejoDe = () => {
      throw new Error("No debía abrir la base: la vista ya estaba guardada");
    };
    expect((await obtenerVistaPublica(empresa, deps)).nombre).toBe("Canchas Lima");
  });

  it("tras un cambio de marca, la vista se arma de nuevo con el color nuevo", async () => {
    const { deps, empresas, empresa, contexto } = await preparar();
    await obtenerVistaPublica(empresa, deps);

    await cambiarColor("#123456", contexto, deps);

    expect((await obtenerVistaPublica(empresas.get(empresa.id) ?? empresa, deps)).colorMarca).toBe("#123456");
  });

  it("una copia vieja o dañada se descarta y se arma otra", async () => {
    const { deps, empresa, cachePublica } = await preparar();
    await cachePublica.guardar(empresa.id, { formato: "viejo" });

    expect((await obtenerVistaPublica(empresa, deps)).canchas).toHaveLength(3);
  });
});

describe("ruta pública", () => {
  async function crearEntorno() {
    const dobles = await preparar();
    const app = crearApp({
      verificadorPara: () => ({ estaDisponible: async () => true }),
      abrirDependencias: () => dobles.deps,
      confiaHostReenviado: () => false,
    });
    return { ...dobles, app };
  }

  it("responde sin sesión, con caché de medio minuto", async () => {
    const { app } = await crearEntorno();
    const respuesta = await app.request("/api/publico/complejo", { headers: { host: "canchas.localhost" } });

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toBe("public, max-age=30");
    expect(await respuesta.json()).toMatchObject({ nombre: "Canchas Lima" });
  });

  it("responde 404 si el complejo no existe y 403 si está suspendido", async () => {
    const { app, deps, empresa } = await crearEntorno();

    expect((await app.request("/api/publico/complejo", { headers: { host: "otro.localhost" } })).status).toBe(404);

    await deps.empresas.cambiarEstado(empresa.id, "suspendida");
    expect((await app.request("/api/publico/complejo", { headers: { host: "canchas.localhost" } })).status).toBe(403);
  });
});
