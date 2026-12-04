import { afterEach, describe, expect, it, vi } from "vitest";
import { leerConfiguracion } from "../../../apps/api/src/infrastructure/config/entorno";
import { abrirRedis } from "../../../apps/api/src/infrastructure/redis/redis-upstash";
import { CorreoResend } from "../../../apps/api/src/infrastructure/correo/correo-resend";
import { htmlConMarca, textoPlano } from "../../../apps/api/src/infrastructure/correo/plantilla";
import { TurnstileCloudflare } from "../../../apps/api/src/infrastructure/seguridad/turnstile";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { crearDobles } from "./dobles";

type Pedido = { url: string; init: RequestInit };

/** Simula `fetch` y guarda lo que se le pidió. */
function fetchFalso(respuesta: Response | Error) {
  const pedidos: Pedido[] = [];
  const pedir = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    if (respuesta instanceof Error) throw respuesta;
    return respuesta;
  }) as unknown as typeof fetch;
  return { pedir, pedidos };
}

const CORREO = { para: "ana@ejemplo.pe", asunto: "Te invitaron", texto: "Crea tu contraseña <ya>.", enlace: "https://canchas.pichangaflow.online/enlace?token=abc" };

describe("plantilla de correo", () => {
  it("incluye la marca, el botón y escapa el texto", () => {
    const html = htmlConMarca(CORREO);

    expect(html).toContain("PichangaFlow");
    expect(html).toContain('href="https://canchas.pichangaflow.online/enlace?token=abc"');
    expect(html).toContain("&#60;ya&#62;");
    expect(html).not.toContain("<ya>");
  });

  it("usa el texto del botón de cada correo", () => {
    expect(htmlConMarca({ ...CORREO, textoBoton: "Crear mi contraseña" })).toContain(">Crear mi contraseña</a>");
    expect(htmlConMarca(CORREO)).toContain(">Continuar</a>");
  });

  it("tiene versión de solo texto con el enlace", () => {
    expect(textoPlano(CORREO)).toContain(CORREO.enlace);
  });
});

describe("correo con Resend", () => {
  it("envía remitente, destinatario, asunto, HTML y texto", async () => {
    const { pedir, pedidos } = fetchFalso(new Response("{}", { status: 200 }));

    await new CorreoResend("clave-secreta", "PichangaFlow <no-responder@pichangaflow.online>", pedir).enviar(CORREO);

    const cuerpo = JSON.parse(String(pedidos[0]?.init.body));
    expect(pedidos[0]?.url).toBe("https://api.resend.com/emails");
    expect(new Headers(pedidos[0]?.init.headers).get("authorization")).toBe("Bearer clave-secreta");
    expect(cuerpo).toMatchObject({ from: "PichangaFlow <no-responder@pichangaflow.online>", to: ["ana@ejemplo.pe"], subject: "Te invitaron" });
    expect(cuerpo.html).toContain("Continuar");
    expect(cuerpo.text).toContain(CORREO.enlace);
  });

  it.each([new Response("{}", { status: 422 }), new Error("sin red")])("explica el fallo sin mostrar la clave", async (respuesta) => {
    const { pedir } = fetchFalso(respuesta);

    const envio = new CorreoResend("clave-secreta", "a@b.pe", pedir).enviar(CORREO);

    await expect(envio).rejects.toMatchObject({ codigo: "correo_no_enviado" });
    await expect(envio).rejects.not.toThrow("clave-secreta");
  });
});

describe("Turnstile", () => {
  it("acepta un token válido y envía el secreto, el token y la IP", async () => {
    const { pedir, pedidos } = fetchFalso(Response.json({ success: true }));

    expect(await new TurnstileCloudflare("secreto", pedir).esHumano("token", "1.1.1.1")).toBe(true);

    const datos = pedidos[0]?.init.body as FormData;
    expect([datos.get("secret"), datos.get("response"), datos.get("remoteip")]).toEqual(["secreto", "token", "1.1.1.1"]);
  });

  it("rechaza un token inválido, la falta de token y un fallo de red", async () => {
    expect(await new TurnstileCloudflare("s", fetchFalso(Response.json({ success: false })).pedir).esHumano("token", "1.1.1.1")).toBe(false);
    expect(await new TurnstileCloudflare("s", fetchFalso(Response.json({ success: true })).pedir).esHumano(undefined, "1.1.1.1")).toBe(false);
    expect(await new TurnstileCloudflare("s", fetchFalso(new Error("sin red")).pedir).esHumano("token", "1.1.1.1")).toBe(false);
  });
});

describe("configuración", () => {
  const BASE = {
    DATABASE_URL: "postgres://directa/pf_control",
    ARCHIVOS: { put: async () => null, get: async () => null, delete: async () => {} },
    CONFIG: { get: async () => null, put: async () => {}, delete: async () => {} },
    SALA_EMPRESA: { idFromName: () => "sala", get: () => ({ fetch: async () => new Response(null) }) },
  };

  it("exige el bucket de archivos y el espacio KV también en local", () => {
    expect(() => leerConfiguracion({ DATABASE_URL: BASE.DATABASE_URL, CONFIAR_HOST_REENVIADO: "si" })).toThrow("Falta configurar: ARCHIVOS, CONFIG, SALA_EMPRESA");
  });

  it("en local basta la conexión directa", () => {
    expect(leerConfiguracion({ ...BASE, CONFIAR_HOST_REENVIADO: "si" })).toMatchObject({ esLocal: true, resend: null, secretoTurnstile: null });
  });

  it("en producción exige los secretos y nombra solo los que faltan", () => {
    expect(() => leerConfiguracion({ ...BASE, RESEND_API_KEY: "x" })).toThrow("Falta configurar: CORREO_REMITENTE, TURNSTILE_SECRET_KEY");
    expect(() => leerConfiguracion({})).toThrow("DATABASE_URL");
  });

  it("usa Hyperdrive para el control y la conexión directa para crear bases", () => {
    const configuracion = leerConfiguracion({
      ...BASE,
      HYPERDRIVE: { connectionString: "postgres://hyperdrive/pf_control" },
      RESEND_API_KEY: "clave",
      CORREO_REMITENTE: "a@b.pe",
      TURNSTILE_SECRET_KEY: "secreto",
    });

    expect(configuracion).toMatchObject({
      cadenaControl: "postgres://hyperdrive/pf_control",
      cadenaDirecta: "postgres://directa/pf_control",
      esLocal: false,
      resend: { clave: "clave", remitente: "a@b.pe" },
      secretoTurnstile: "secreto",
    });
  });
});

describe("Upstash Redis", () => {
  it("con una URL mal pegada (entre comillas) sigue sin Redis en vez de caerse", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(abrirRedis("'https://ejemplo.upstash.io'", "token")).toBeNull();
    expect(error).toHaveBeenCalledOnce();
    expect(abrirRedis("https://ejemplo.upstash.io", "token")).not.toBeNull();
    error.mockRestore();
  });
});

describe("verificación anti-bots en las rutas", () => {
  it.each(["/api/acceso/ingresar", "/api/acceso/recuperar", "/api/cuentas"])("%s rechaza a un bot", async (ruta) => {
    const { deps } = crearDobles();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => deps, confiaHostReenviado: () => false });

    const respuesta = await app.request(ruta, {
      method: "POST",
      headers: { host: "canchas.localhost", "content-type": "application/json", "cf-turnstile-response": "bot" },
      body: "{}",
    });

    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toMatchObject({ codigo: "verificacion_fallida" });
  });
});

describe("llamadas de red como en Workers", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Imita a los Workers: `fetch` falla si se llama como método de otro objeto. */
  function fetchEstricto(respuesta: () => Response) {
    vi.stubGlobal("fetch", function (this: unknown) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(respuesta());
    });
  }

  it("Turnstile usa fetch sin ligarlo al adaptador", async () => {
    fetchEstricto(() => Response.json({ success: true }));

    expect(await new TurnstileCloudflare("secreto").esHumano("token", "1.1.1.1")).toBe(true);
  });

  it("Resend usa fetch sin ligarlo al adaptador", async () => {
    fetchEstricto(() => new Response("{}", { status: 200 }));

    await expect(new CorreoResend("clave", "a@b.pe").enviar(CORREO)).resolves.toBeUndefined();
  });
});
