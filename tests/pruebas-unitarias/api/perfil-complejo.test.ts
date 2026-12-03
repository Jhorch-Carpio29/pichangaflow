import { ajustarContraste, contrasteConBlanco, esquemaPerfilComplejo, esquemaPerfilCompleto } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import {
  agregarFoto,
  cambiarColor,
  cambiarLogo,
  guardarPerfil,
  obtenerPerfil,
  ordenarFotos,
  quitarFoto,
  quitarLogo,
} from "../../../apps/api/src/application/casos-de-uso/complejo/perfil";
import { invitarPersonal } from "../../../apps/api/src/application/casos-de-uso/personal/gestionar-personal";
import { claveDeArchivo, esClaveSegura, tipoRealDeImagen, validarImagen } from "../../../apps/api/src/domain/complejo/imagenes";
import { htmlConMarca, textoPlano } from "../../../apps/api/src/infrastructure/correo/plantilla";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, direccionDe, usuarioDePrueba } from "./dobles";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const PDF = new TextEncoder().encode("%PDF-1.7");

const PERFIL = {
  nombre: "Canchas Lima",
  descripcion: "Cinco canchas de grass sintético",
  direccion: "Av. Los Héroes 123, Ayacucho",
  latitud: -13.1588,
  longitud: -74.2232,
  telefono: "066 312345",
  whatsapp: "987654321",
  horarioAtencion: "Lunes a domingo, 8:00 a 23:00",
  servicios: ["cochera", "vestuarios"] as const,
};

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = () => ({
    empresa: dobles.empresas.get(empresa.id) ?? empresa,
    usuario: ADMIN,
  });
  return { ...dobles, empresa, contexto };
}

describe("color de marca", () => {
  it("deja igual un color que ya se lee", () => {
    expect(ajustarContraste("#0B6E4F")).toEqual({
      color: "#0b6e4f",
      ajustado: false,
    });
  });

  it("oscurece un color claro hasta lograr 4.5:1", () => {
    const { color, ajustado } = ajustarContraste("#ffe066");
    expect(ajustado).toBe(true);
    expect(contrasteConBlanco(color)).toBeGreaterThanOrEqual(4.5);
  });

  it("el blanco termina en un tono oscuro legible", () => {
    expect(contrasteConBlanco(ajustarContraste("#ffffff").color)).toBeGreaterThanOrEqual(4.5);
  });

  it("guarda el color ajustado, lo audita y renueva la copia pública", async () => {
    const { deps, empresa, contexto, complejoDe, cachePublica } = await preparar();
    await cachePublica.guardar(empresa.id, { vieja: true });

    const resultado = await cambiarColor("#88ee88", contexto(), deps);

    expect(resultado.ajustado).toBe(true);
    expect((await deps.empresas.buscarPorId(empresa.id))?.colorMarca).toBe(resultado.colorMarca);
    expect(complejoDe(empresa).datos.auditoria.at(-1)?.accion).toBe("marca.color");
    expect(await cachePublica.leer(empresa.id)).toBeNull();
  });
});

describe("imágenes", () => {
  it("reconoce PNG, JPG y WebP por sus bytes", () => {
    expect([tipoRealDeImagen(PNG), tipoRealDeImagen(JPG), tipoRealDeImagen(WEBP), tipoRealDeImagen(PDF)]).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
      null,
    ]);
  });

  it("rechaza vacías, pesadas y de otro tipo", () => {
    expect(() => validarImagen(new Uint8Array(), 10)).toThrow("Elige una imagen");
    expect(() => validarImagen(PNG, 4)).toThrow(expect.objectContaining({ codigo: "archivo_muy_pesado" }));
    expect(() => validarImagen(PDF, 100)).toThrow(expect.objectContaining({ codigo: "tipo_no_permitido" }));
    expect(validarImagen(JPG, 100)).toEqual({
      tipo: "image/jpeg",
      extension: "jpg",
    });
  });

  it("solo acepta claves creadas por el sistema", () => {
    const clave = claveDeArchivo(crypto.randomUUID(), "fotos", crypto.randomUUID(), "webp");
    expect(esClaveSegura(clave)).toBe(true);
    expect(esClaveSegura("../secreto.png")).toBe(false);
    expect(esClaveSegura(`${crypto.randomUUID()}/otra/${crypto.randomUUID()}.png`)).toBe(false);
  });
});

describe("perfil del complejo", () => {
  it("valida WhatsApp, punto en el Perú y punto completo", () => {
    expect(esquemaPerfilComplejo.safeParse(PERFIL).success).toBe(true);
    expect(esquemaPerfilComplejo.safeParse({ ...PERFIL, whatsapp: "123" }).success).toBe(false);
    expect(
      esquemaPerfilComplejo.safeParse({
        ...PERFIL,
        latitud: 40.4,
        longitud: -3.7,
      }).success,
    ).toBe(false);
    expect(esquemaPerfilComplejo.safeParse({ ...PERFIL, longitud: null }).success).toBe(false);
    expect(
      esquemaPerfilComplejo.parse({
        ...PERFIL,
        telefono: "",
        descripcion: "  ",
      }),
    ).toMatchObject({ telefono: null, descripcion: null });
  });

  it("guarda el perfil, cambia el nombre en control y lo audita", async () => {
    const { deps, empresa, contexto, complejoDe } = await preparar();

    await guardarPerfil(esquemaPerfilComplejo.parse({ ...PERFIL, nombre: "Canchas Lima Norte" }), contexto(), deps);
    const perfil = await obtenerPerfil(contexto().empresa, deps);

    expect(perfil).toMatchObject({
      nombre: "Canchas Lima Norte",
      whatsapp: "987654321",
      servicios: ["cochera", "vestuarios"],
      logoUrl: null,
      fotos: [],
    });
    expect(esquemaPerfilCompleto.safeParse(perfil).success).toBe(true);
    expect(complejoDe(empresa).datos.auditoria.map((cambio) => cambio.accion)).toEqual(["perfil.editar"]);
  });

  it("sin cambio de nombre no toca la base de control", async () => {
    const { deps, contexto } = await preparar();
    let llamadas = 0;
    deps.empresas.actualizarMarca = async () => {
      llamadas += 1;
      throw new Error("no debía llamarse");
    };

    await guardarPerfil(esquemaPerfilComplejo.parse(PERFIL), contexto(), deps);
    expect(llamadas).toBe(0);
  });
});

describe("logo", () => {
  it("sube el logo, reemplaza el anterior y lo quita", async () => {
    const { deps, empresa, contexto, archivos } = await preparar();

    const primero = await cambiarLogo(PNG, contexto(), deps);
    const segundo = await cambiarLogo(JPG, contexto(), deps);

    expect(segundo.logoUrl).toMatch(new RegExp(`^/api/archivos/${empresa.id}/logo/.+\\.jpg$`));
    expect(archivos.archivos.size).toBe(1);
    expect(archivos.archivos.has(primero.logoUrl.replace("/api/archivos/", ""))).toBe(false);

    await quitarLogo(contexto(), deps);
    expect((await deps.empresas.buscarPorId(empresa.id))?.logoClave).toBeNull();
    expect(archivos.archivos.size).toBe(0);
  });

  it("quitar sin logo no hace nada", async () => {
    const { deps, contexto, complejoDe, empresa } = await preparar();
    await quitarLogo(contexto(), deps);
    expect(complejoDe(empresa).datos.auditoria).toHaveLength(0);
  });

  it("no guarda nada si la imagen no sirve", async () => {
    const { deps, contexto, archivos } = await preparar();
    await expect(cambiarLogo(PDF, contexto(), deps)).rejects.toMatchObject({
      codigo: "tipo_no_permitido",
    });
    expect(archivos.archivos.size).toBe(0);
  });
});

describe("fotos del complejo", () => {
  it("permite hasta 8 fotos", async () => {
    const { deps, contexto } = await preparar();

    for (let i = 0; i < 8; i += 1) await agregarFoto(WEBP, contexto(), deps);

    await expect(agregarFoto(WEBP, contexto(), deps)).rejects.toMatchObject({
      codigo: "limite_alcanzado",
    });
  });

  it("ordena solo con las mismas fotos y quita una", async () => {
    const { deps, contexto, archivos } = await preparar();
    const a = await agregarFoto(PNG, contexto(), deps);
    const b = await agregarFoto(JPG, contexto(), deps);

    await expect(ordenarFotos([a.id], contexto(), deps)).rejects.toMatchObject({
      codigo: "datos_invalidos",
    });
    await expect(ordenarFotos([a.id, a.id], contexto(), deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });

    await ordenarFotos([b.id, a.id], contexto(), deps);
    expect((await obtenerPerfil(contexto().empresa, deps)).fotos.map((foto) => foto.id)).toEqual([b.id, a.id]);

    await quitarFoto(a.id, contexto(), deps);
    expect(archivos.archivos.size).toBe(1);
    await expect(quitarFoto(a.id, contexto(), deps)).rejects.toMatchObject({
      codigo: "recurso_no_encontrado",
    });
  });
});

describe("rutas de Mi complejo", () => {
  async function crearEntorno() {
    const admin = usuarioDePrueba("dueno@ejemplo.pe", {
      hashClave: "hash:clave",
    });
    const cajero = usuarioDePrueba("caja@ejemplo.pe", {
      hashClave: "hash:clave",
    });
    const dobles = crearDobles({ usuarios: [ADMIN, admin, cajero] });
    const empresa = await dobles.empresaActiva("canchas");
    await dobles.deps.membresias.guardar({
      usuarioId: admin.id,
      empresaId: empresa.id,
      rol: "admin_empresa",
    });
    await dobles.deps.membresias.guardar({
      usuarioId: cajero.id,
      empresaId: empresa.id,
      rol: "cajero",
    });

    const app = crearApp({
      verificadorPara: () => ({ estaDisponible: async () => true }),
      abrirDependencias: () => dobles.deps,
      confiaHostReenviado: () => false,
    });

    const ingresar = async (correo: string) => {
      const respuesta = await app.request("/api/acceso/ingresar", {
        method: "POST",
        headers: {
          host: "canchas.localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({ correo, clave: "clave" }),
      });
      return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
    };

    const pedir = (ruta: string, cookie: string, method = "GET", body?: BodyInit, tipo = "application/json") =>
      app.request(ruta, {
        method,
        headers: { host: "canchas.localhost", cookie, "content-type": tipo },
        body,
      });

    return { ...dobles, app, empresa, admin, cajero, ingresar, pedir };
  }

  it("el Cajero y los visitantes no cambian la configuración", async () => {
    const { cajero, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    expect((await pedir("/api/complejo/perfil", cookie)).status).toBe(403);
    expect((await pedir("/api/complejo/logo", cookie, "PUT", PNG, "image/png")).status).toBe(403);
    expect((await pedir("/api/complejo/marca", "", "PUT", JSON.stringify({ colorMarca: "#000000" }))).status).toBe(401);
  });

  it("el admin guarda perfil, color, logo y fotos, y el logo se sirve con caché larga", async () => {
    const { admin, ingresar, pedir, app } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    expect((await pedir("/api/complejo/perfil", cookie, "PUT", JSON.stringify(PERFIL))).status).toBe(204);
    expect(await (await pedir("/api/complejo/marca", cookie, "PUT", JSON.stringify({ colorMarca: "#ffffff" }))).json()).toMatchObject({ ajustado: true });

    const { logoUrl } = (await (await pedir("/api/complejo/logo", cookie, "PUT", PNG, "image/png")).json()) as { logoUrl: string };
    const foto = await pedir("/api/complejo/fotos", cookie, "POST", WEBP, "image/webp");
    expect(foto.status).toBe(201);

    const actual = await (
      await app.request("/api/empresa-actual", {
        headers: { host: "canchas.localhost" },
      })
    ).json();
    expect(actual).toMatchObject({ logoUrl });

    const imagen = await app.request(logoUrl, {
      headers: { host: "canchas.localhost" },
    });
    expect(imagen.status).toBe(200);
    expect(imagen.headers.get("content-type")).toBe("image/png");
    expect(imagen.headers.get("cache-control")).toContain("immutable");

    const perfil = await (await pedir("/api/complejo/perfil", cookie)).json();
    expect(perfil).toMatchObject({
      nombre: "Canchas Lima",
      logoUrl,
      fotos: [expect.objectContaining({ url: expect.stringContaining("/fotos/") })],
    });
  });

  it("responde 415, 413, 422 y 404 con mensajes claros", async () => {
    const { admin, ingresar, pedir, app } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    expect((await pedir("/api/complejo/logo", cookie, "PUT", PDF, "application/pdf")).status).toBe(415);
    expect((await pedir("/api/complejo/logo", cookie, "PUT", new Uint8Array(3 * 1024 * 1024).fill(0xff), "image/jpeg")).status).toBe(413);
    expect((await pedir("/api/complejo/perfil", cookie, "PUT", JSON.stringify({ ...PERFIL, whatsapp: "1" }))).status).toBe(422);
    expect((await pedir(`/api/complejo/fotos/${crypto.randomUUID()}`, cookie, "DELETE")).status).toBe(404);
    expect(
      (
        await app.request("/api/archivos/../../etc/passwd", {
          headers: { host: "canchas.localhost" },
        })
      ).status,
    ).toBe(404);
  });

  it("ordena y quita fotos, y quita el logo", async () => {
    const { admin, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);
    const a = (await (await pedir("/api/complejo/fotos", cookie, "POST", PNG, "image/png")).json()) as { id: string };
    const b = (await (await pedir("/api/complejo/fotos", cookie, "POST", JPG, "image/jpeg")).json()) as { id: string };

    expect((await pedir("/api/complejo/fotos/orden", cookie, "PUT", JSON.stringify({ ids: [b.id, a.id] }))).status).toBe(204);
    expect((await pedir(`/api/complejo/fotos/${a.id}`, cookie, "DELETE")).status).toBe(204);
    expect((await pedir("/api/complejo/logo", cookie, "DELETE")).status).toBe(204);
  });
});

describe("correos con la marca del complejo", () => {
  it("la invitación al personal lleva nombre, color y logo del complejo", async () => {
    const { deps, empresa, correos, contexto } = await preparar();
    await cambiarColor("#123456", contexto(), deps);
    await cambiarLogo(PNG, contexto(), deps);

    await invitarPersonal({ nombre: "Ana Caja", correo: "ana@ejemplo.pe", rol: "cajero" }, contexto().empresa, direccionDe, deps);

    expect(correos.at(-1)?.marca).toEqual({
      nombre: "Canchas Lima",
      color: "#123456",
      logoUrl: expect.stringMatching(new RegExp(`^http://canchas\.localhost:3000/api/archivos/${empresa.id}/logo/`)),
    });
  });

  it("la plantilla usa la marca y, sin ella, la de PichangaFlow", () => {
    const base = {
      para: "a@b.pe",
      asunto: "Hola",
      texto: "Texto",
      enlace: "https://x.pe",
    };
    const conMarca = htmlConMarca({
      ...base,
      marca: {
        nombre: "Canchas <Lima>",
        color: "#123456",
        logoUrl: "https://x.pe/logo.png",
      },
    });

    expect(conMarca).toContain("background:#123456");
    expect(conMarca).toContain('src="https://x.pe/logo.png"');
    expect(conMarca).toContain("Canchas &#60;Lima&#62; · Con tecnología de PichangaFlow");
    expect(htmlConMarca(base)).toContain("PichangaFlow · Hecho en Perú");
    expect(
      htmlConMarca({
        ...base,
        marca: { nombre: "Sin Logo", color: null, logoUrl: null },
      }),
    ).toContain(">Sin Logo</td>");
    expect(
      textoPlano({
        ...base,
        marca: { nombre: "Canchas", color: null, logoUrl: null },
      }),
    ).toContain("Canchas · Con tecnología de PichangaFlow");
  });
});
