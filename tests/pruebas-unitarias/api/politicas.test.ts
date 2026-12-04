import { esquemaDatosMedioPago, esquemaPoliticas, POLITICAS_POR_DEFECTO } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import {
  cambiarQrMedioPago,
  guardarMedioPago,
  guardarPoliticas,
  listarMediosPago,
  obtenerPoliticas,
} from "../../../apps/api/src/application/casos-de-uso/complejo/politicas";
import { validarActivacion } from "../../../apps/api/src/domain/complejo/politicas";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PDF = new TextEncoder().encode("%PDF-1.7");

const YAPE = { numero: "987654321", titular: "Canchas Lima SAC", activo: true };

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  return { ...dobles, empresa, contexto };
}

describe("políticas (RF-CFG-09)", () => {
  it("empieza con los valores por defecto: separación de 5 min y aviso a los 30 min", async () => {
    const { deps, empresa } = await preparar();
    expect(await obtenerPoliticas(empresa, deps)).toEqual(POLITICAS_POR_DEFECTO);
    expect(POLITICAS_POR_DEFECTO).toMatchObject({ separacionMin: 5, avisoPagoMin: 30 });
  });

  it("valida límites y que la anticipación mínima sea menor que la máxima", () => {
    expect(esquemaPoliticas.safeParse(POLITICAS_POR_DEFECTO).success).toBe(true);
    expect(esquemaPoliticas.safeParse({ ...POLITICAS_POR_DEFECTO, separacionMin: 1 }).success).toBe(false);
    expect(esquemaPoliticas.safeParse({ ...POLITICAS_POR_DEFECTO, adelantoEventoPct: 120 }).success).toBe(false);
    expect(esquemaPoliticas.safeParse({ ...POLITICAS_POR_DEFECTO, anticipacionMinHoras: 48, anticipacionMaxDias: 2 }).success).toBe(false);
    expect(esquemaPoliticas.parse({ ...POLITICAS_POR_DEFECTO, separacionMin: "10" }).separacionMin).toBe(10);
  });

  it("guarda las políticas y las audita", async () => {
    const { deps, empresa, contexto, complejoDe } = await preparar();
    const nuevas = { ...POLITICAS_POR_DEFECTO, separacionMin: 10, cancelacionHoras: 12 };

    await guardarPoliticas(nuevas, contexto, deps);

    expect(await obtenerPoliticas(empresa, deps)).toEqual(nuevas);
    expect(complejoDe(empresa).datos.auditoria.at(-1)).toMatchObject({ accion: "politicas.editar", antes: POLITICAS_POR_DEFECTO, despues: nuevas });
  });
});

describe("medios de pago (RF-CFG-10)", () => {
  it("valida el número y el titular", () => {
    expect(esquemaDatosMedioPago.safeParse(YAPE).success).toBe(true);
    expect(esquemaDatosMedioPago.safeParse({ ...YAPE, numero: "12345" }).success).toBe(false);
    expect(esquemaDatosMedioPago.safeParse({ ...YAPE, titular: "AB" }).success).toBe(false);
    expect(esquemaDatosMedioPago.parse({ numero: "", titular: "", activo: false })).toEqual({ numero: null, titular: null, activo: false });
  });

  it("solo se activa con QR, número y titular; la tarjeta solo en la demo", () => {
    expect(() => validarActivacion("yape", YAPE, null)).toThrow(expect.objectContaining({ codigo: "accion_no_permitida" }));
    expect(() => validarActivacion("yape", { ...YAPE, titular: null }, "qr.png")).toThrow();
    expect(() => validarActivacion("yape", YAPE, "qr.png")).not.toThrow();
    expect(() => validarActivacion("plin", { ...YAPE, activo: false }, null)).not.toThrow();
    expect(() => validarActivacion("culqi", { numero: null, titular: null, activo: true }, null)).toThrow(/demo/);
  });

  it("lista los tres medios aunque nadie los haya configurado", async () => {
    const { deps, empresa } = await preparar();
    expect((await listarMediosPago(empresa, deps)).map(({ tipo, activo, qrUrl }) => ({ tipo, activo, qrUrl }))).toEqual([
      { tipo: "yape", activo: false, qrUrl: null },
      { tipo: "plin", activo: false, qrUrl: null },
      { tipo: "culqi", activo: false, qrUrl: null },
    ]);
  });

  it("sube el QR, reemplaza el anterior y luego activa Yape", async () => {
    const { deps, empresa, contexto, archivos } = await preparar();

    await expect(guardarMedioPago("yape", YAPE, contexto, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });

    const primero = await cambiarQrMedioPago("yape", PNG, contexto, deps);
    const segundo = await cambiarQrMedioPago("yape", PNG, contexto, deps);
    expect(segundo.qrUrl).toMatch(new RegExp(`^/api/archivos/${empresa.id}/pagos/`));
    expect(archivos.archivos.has(primero.qrUrl.replace("/api/archivos/", ""))).toBe(false);
    expect(archivos.archivos.size).toBe(1);

    await guardarMedioPago("yape", YAPE, contexto, deps);
    expect((await listarMediosPago(empresa, deps))[0]).toEqual({ tipo: "yape", ...YAPE, qrUrl: segundo.qrUrl });

    await guardarMedioPago("yape", { ...YAPE, activo: false }, contexto, deps);
    expect((await listarMediosPago(empresa, deps))[0]?.activo).toBe(false);
  });

  it("rechaza un QR que no es imagen y un QR para la tarjeta", async () => {
    const { deps, contexto, archivos } = await preparar();

    await expect(cambiarQrMedioPago("plin", PDF, contexto, deps)).rejects.toMatchObject({ codigo: "tipo_no_permitido" });
    await expect(cambiarQrMedioPago("culqi", PNG, contexto, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    expect(archivos.archivos.size).toBe(0);
  });
});

describe("rutas de políticas y medios de pago (cada rol contra cada ruta)", () => {
  async function crearEntorno() {
    const admin = usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave" });
    const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" });
    const dobles = crearDobles({ usuarios: [ADMIN, admin, cajero] });
    const empresa = await dobles.empresaActiva("canchas");
    await dobles.deps.membresias.guardar({ usuarioId: admin.id, empresaId: empresa.id, rol: "admin_empresa" });
    await dobles.deps.membresias.guardar({ usuarioId: cajero.id, empresaId: empresa.id, rol: "cajero" });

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

    return { admin, cajero, ingresar, pedir };
  }

  it("el cajero no ve ni cambia políticas ni medios de pago", async () => {
    const { cajero, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    expect((await pedir("/api/complejo/politicas", cookie)).status).toBe(403);
    expect((await pedir("/api/medios-pago", cookie)).status).toBe(403);
    expect((await pedir("/api/medios-pago/yape", cookie, "PUT", JSON.stringify(YAPE))).status).toBe(403);
    expect((await pedir("/api/medios-pago/yape/qr", cookie, "PUT", PNG, "image/png")).status).toBe(403);
  });

  it("el admin guarda políticas, sube el QR y activa Yape", async () => {
    const { admin, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    expect((await pedir("/api/complejo/politicas", cookie, "PUT", JSON.stringify({ ...POLITICAS_POR_DEFECTO, separacionMin: 8 }))).status).toBe(204);
    expect(await (await pedir("/api/complejo/politicas", cookie)).json()).toMatchObject({ separacionMin: 8 });

    expect((await pedir("/api/medios-pago/yape", cookie, "PUT", JSON.stringify(YAPE))).status).toBe(409);
    expect((await pedir("/api/medios-pago/yape/qr", cookie, "PUT", PNG, "image/png")).status).toBe(200);
    expect((await pedir("/api/medios-pago/yape", cookie, "PUT", JSON.stringify(YAPE))).status).toBe(204);

    const medios = (await (await pedir("/api/medios-pago", cookie)).json()) as { tipo: string; activo: boolean }[];
    expect(medios.find((medio) => medio.tipo === "yape")?.activo).toBe(true);
  });

  it("responde 422 con datos inválidos o un medio que no existe", async () => {
    const { admin, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    expect((await pedir("/api/complejo/politicas", cookie, "PUT", JSON.stringify({ ...POLITICAS_POR_DEFECTO, separacionMin: 99 }))).status).toBe(422);
    expect((await pedir("/api/medios-pago/bitcoin", cookie, "PUT", JSON.stringify(YAPE))).status).toBe(422);
    expect((await pedir("/api/medios-pago/bitcoin/qr", cookie, "PUT", PNG, "image/png")).status).toBe(422);
  });
});
