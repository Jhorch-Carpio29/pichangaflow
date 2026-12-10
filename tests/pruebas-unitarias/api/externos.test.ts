import { describirClima, esRucValido } from "@pichangaflow/shared";
import { describe, expect, it, vi } from "vitest";
import { obtenerVistaPublica } from "../../../apps/api/src/application/casos-de-uso/complejo/publico";
import { climaDelDia, consultarDni, consultarRuc } from "../../../apps/api/src/application/casos-de-uso/externos/consultas";
import { hoyEnLima, sumarDias } from "../../../apps/api/src/domain/complejo/turnos";
import { conMayusculaInicial, dniOculto, fechaIso, nombreCompleto, sexoDe } from "../../../apps/api/src/domain/externos/documentos";
import { CacheExternaEnMemoria, CacheExternaKV, LimiteConsultasRedis } from "../../../apps/api/src/infrastructure/externos/cache-externa";
import { APIPERU, DECOLECTA, DocumentosEnCadena, FACTILIZA, proveedoresConClave, type Proveedor } from "../../../apps/api/src/infrastructure/externos/documentos-en-cadena";
import { ClimaOpenMeteo } from "../../../apps/api/src/infrastructure/externos/open-meteo";
import { crearDobles } from "./dobles";
import { CONTRIBUYENTE, PERSONA } from "./dobles-externos";
import { crearEntorno, probarMatriz } from "./matriz-rutas";

/** 013: DNI, RUC y clima (RF-EXT-01, 02 y 04). */

const responder = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

describe("reglas", () => {
  it("valida el RUC con su dígito verificador", () => {
    expect(esRucValido("20131312955")).toBe(true);
    expect(esRucValido("20131312956")).toBe(false);
    expect(esRucValido("30131312955")).toBe(false);
    expect(esRucValido("2013131295")).toBe(false);
    expect(esRucValido("10467793549")).toBe(true);
  });

  it("pone mayúscula inicial y deja en minúscula las partículas", () => {
    expect(conMayusculaInicial("  PÉREZ DE LA CRUZ ")).toBe("Pérez de la Cruz");
    expect(nombreCompleto("JUAN CARLOS", "QUISPE", "")).toBe("Juan Carlos Quispe");
    expect(dniOculto("45678912")).toBe("******12");
  });

  it("normaliza la fecha de nacimiento y el sexo de Factiliza", () => {
    expect(fechaIso("1990-05-20")).toBe("1990-05-20");
    expect(fechaIso("20/05/1990")).toBe("1990-05-20");
    expect(fechaIso("31/02/1990")).toBeNull();
    expect(fechaIso("ayer")).toBeNull();
    expect(fechaIso(null)).toBeNull();
    expect(sexoDe("MASCULINO")).toBe("M");
    expect(sexoDe("f")).toBe("F");
    expect(sexoDe("X")).toBeNull();
    expect(sexoDe(null)).toBeNull();
  });

  it("traduce los códigos del clima", () => {
    expect(describirClima(0).texto).toBe("Despejado");
    expect(describirClima(2).tipo).toBe("nublado");
    expect(describirClima(3).texto).toBe("Nublado");
    expect(describirClima(45).tipo).toBe("neblina");
    expect(describirClima(53).tipo).toBe("llovizna");
    expect(describirClima(63).tipo).toBe("lluvia");
    expect(describirClima(81).tipo).toBe("lluvia");
    expect(describirClima(73).tipo).toBe("nieve");
    expect(describirClima(96).tipo).toBe("tormenta");
    expect(describirClima(19).texto).toBe("Variable");
  });
});

describe("cada API traduce su respuesta al mismo formato", () => {
  const casos: [Proveedor, unknown, unknown][] = [
    [
      DECOLECTA,
      { first_name: "JUAN CARLOS", first_last_name: "PEREZ", second_last_name: "DE LA CRUZ", full_name: "PEREZ DE LA CRUZ JUAN CARLOS", document_number: "45678912" },
      { razon_social: "EMPRESA SAC", numero_documento: "20131312955", estado: "ACTIVO", condicion: "HABIDO", direccion: "AV. LIMA 123" },
    ],
    [
      APIPERU,
      { success: true, data: { nombres: "JUAN CARLOS", apellido_paterno: "PEREZ", apellido_materno: "DE LA CRUZ", numero: "45678912" } },
      { success: true, data: { nombre_o_razon_social: "EMPRESA SAC", direccion_completa: "AV. LIMA 123", estado: "ACTIVO", condicion: "HABIDO" } },
    ],
    [
      FACTILIZA,
      { status: 200, success: true, data: { nombres: "JUAN CARLOS", apellido_paterno: "PEREZ", apellido_materno: "DE LA CRUZ" } },
      { status: 200, success: true, data: { nombre_o_razon_social: "EMPRESA SAC", direccion: "AV. LIMA 123", estado: "ACTIVO", condicion: "HABIDO" } },
    ],
  ];

  it.each(casos)("%s", (proveedor, dni, ruc) => {
    expect(proveedor.leerDni(dni, "45678912")).toMatchObject({ numero: "45678912", nombres: "Juan Carlos", apellidoPaterno: "Perez", apellidoMaterno: "De la Cruz", nombreCompleto: "Juan Carlos Perez de la Cruz", fuente: proveedor.nombre });
    expect(proveedor.leerRuc(ruc, "20131312955")).toEqual({ numero: "20131312955", razonSocial: "EMPRESA SAC", direccion: "AV. LIMA 123", estado: "ACTIVO", condicion: "HABIDO", fuente: proveedor.nombre });
    expect(proveedor.leerDni({ data: {} }, "45678912")).toBeNull();
    expect(proveedor.leerRuc(null, "20131312955")).toBeNull();
  });

  it("solo Factiliza trae la ficha completa", () => {
    expect(DECOLECTA.leerDni(casos[0]?.[1], "45678912")).toMatchObject({ direccion: null, fechaNacimiento: null, sexo: null });
    expect(
      FACTILIZA.leerDni(
        { data: { nombres: "ANA", apellido_paterno: "RUIZ", apellido_materno: "", direccion: "JR. LIMA 123", distrito: "SAN JUAN BAUTISTA", provincia: "HUAMANGA", departamento: "AYACUCHO", fecha_nacimiento: "20/05/1990", sexo: "FEMENINO" } },
        "45678912",
      ),
    ).toEqual({
      numero: "45678912", nombres: "Ana", apellidoPaterno: "Ruiz", apellidoMaterno: "", nombreCompleto: "Ana Ruiz",
      direccion: "JR. LIMA 123", distrito: "San Juan Bautista", provincia: "Huamanga", departamento: "Ayacucho", fechaNacimiento: "1990-05-20", sexo: "F", fuente: "Factiliza",
    });
  });

  it("arma cada pedido con su método y su número", () => {
    expect(DECOLECTA.dni("45678912").url).toContain("numero=45678912");
    expect(APIPERU.ruc("20131312955")).toMatchObject({ metodo: "POST", cuerpo: { ruc: "20131312955" } });
    expect(FACTILIZA.ruc("20131312955").url).toMatch(/ruc\/info\/20131312955$/);
    expect(APIPERU.leerRuc({ data: { nombre_o_razon_social: "X", direccion: "-" } }, "1")?.direccion).toBeNull();
  });
});

describe("cadena de APIs (RNF-REN-06, RNF-DIS-04)", () => {
  it("usa solo las APIs con clave, en orden", () => {
    expect(proveedoresConClave({ factiliza: "f", decolecta: "d" }).map(({ proveedor }) => proveedor.nombre)).toEqual(["Decolecta", "Factiliza"]);
    expect(proveedoresConClave({})).toEqual([]);
  });

  it("si una falla o no lo conoce, pasa a la siguiente y envía la clave como Bearer", async () => {
    const pedidos: { url: string; clave: string | null }[] = [];
    const pedir = vi.fn(async (url: RequestInfo | URL, opciones?: RequestInit) => {
      pedidos.push({ url: String(url), clave: new Headers(opciones?.headers).get("authorization") });
      if (String(url).includes("decolecta")) return responder({ error: "caído" }, 500);
      if (String(url).includes("apiperu")) return responder({ success: false }, 404);
      return responder({ data: { nombres: "ANA", apellido_paterno: "RUIZ", apellido_materno: "SOTO" } });
    }) as unknown as typeof fetch;
    const cadena = new DocumentosEnCadena(proveedoresConClave({ decolecta: "d", apiperu: "a", factiliza: "f" }), pedir);
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect((await cadena.dni("45678912"))?.nombreCompleto).toBe("Ana Ruiz Soto");
    expect(pedidos.map(({ clave }) => clave)).toEqual(["Bearer d", "Bearer a", "Bearer f"]);
    expect(aviso.mock.calls.flat().join(" ")).not.toContain("45678912");
    aviso.mockRestore();
  });

  it("con la ficha completa (personal) prueba Factiliza primero", async () => {
    const urls: string[] = [];
    const pedir = (async (url: RequestInfo | URL) => {
      urls.push(String(url));
      return responder(String(url).includes("decolecta") ? { first_name: "ANA", first_last_name: "RUIZ", second_last_name: "SOTO" } : { data: { nombres: "ANA", apellido_paterno: "RUIZ", apellido_materno: "SOTO" } });
    }) as typeof fetch;
    const cadena = new DocumentosEnCadena(proveedoresConClave({ decolecta: "d", apiperu: "a", factiliza: "f" }), pedir);

    expect((await cadena.dni("45678912", true))?.fuente).toBe("Factiliza");
    expect((await cadena.dni("45678912"))?.fuente).toBe("Decolecta");
    expect(urls.map((url) => new URL(url).hostname)).toEqual(["api.factiliza.com", "api.decolecta.com"]);
  });

  it("responde null si nadie contesta a tiempo, sin pasar del plazo", async () => {
    const lento = (async (_url: RequestInfo | URL, opciones?: RequestInit) =>
      new Promise<Response>((_resolver, rechazar) => opciones?.signal?.addEventListener("abort", () => rechazar(new DOMException("tiempo", "TimeoutError"))))) as typeof fetch;
    const cadena = new DocumentosEnCadena(proveedoresConClave({ decolecta: "d", apiperu: "a", factiliza: "f" }), lento, 400);
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const inicio = Date.now();

    expect(await cadena.ruc("20131312955")).toBeNull();
    expect(Date.now() - inicio).toBeLessThan(900);
    aviso.mockRestore();
  });

  it("sin claves responde null sin salir a la red", async () => {
    const pedir = vi.fn() as unknown as typeof fetch;
    expect(await new DocumentosEnCadena([], pedir).dni("45678912")).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe("Open-Meteo (RF-EXT-04)", () => {
  it("pide el día en hora de Lima y devuelve cada hora redondeada", async () => {
    let pedida = "";
    const pedir = (async (url: RequestInfo | URL) => {
      pedida = String(url);
      return responder({ hourly: { time: ["2026-12-10T19:00", "2026-12-10T20:00", "2026-12-10T21:00"], temperature_2m: [19.4, 18.6, null], precipitation_probability: [10, null, 5], weather_code: [2, 61, 3] } });
    }) as typeof fetch;

    expect(await new ClimaOpenMeteo(pedir).porHora(-13.16, -74.22, "2026-12-10")).toEqual([
      { hora: "19:00", temperatura: 19, lluvia: 10, codigo: 2 },
      { hora: "20:00", temperatura: 19, lluvia: null, codigo: 61 },
    ]);
    expect(pedida).toContain("timezone=America%2FLima");
    expect(pedida).toContain("start_date=2026-12-10&end_date=2026-12-10");
  });

  it("lanza un error si el servicio falla", async () => {
    await expect(new ClimaOpenMeteo((async () => responder({}, 503)) as typeof fetch).porHora(0, 0, "2026-12-10")).rejects.toThrow("503");
  });
});

describe("caché y límite", () => {
  it("la caché en memoria vence", async () => {
    let ahora = 0;
    const cache = new CacheExternaEnMemoria(() => ahora);
    await cache.guardar("x", 1, 60);
    expect(await cache.leer("x")).toBe(1);
    ahora = 61_000;
    expect(await cache.leer("x")).toBeNull();
  });

  it("KV guarda con prefijo y vencimiento mínimo, y si falla no rompe", async () => {
    const puestos: unknown[] = [];
    const kv = { get: async (clave: string) => (clave === "externo:x" ? 1 : null), put: async (...args: unknown[]) => void puestos.push(args), delete: async () => {} };
    const cache = new CacheExternaKV(kv);
    await cache.guardar("x", { a: 1 }, 10);
    expect(puestos).toEqual([["externo:x", '{"a":1}', { expirationTtl: 60 }]]);
    expect(await cache.leer("x")).toBe(1);

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const roto = new CacheExternaKV({ get: async () => Promise.reject(new Error("kv")), put: async () => Promise.reject(new Error("kv")), delete: async () => {} });
    expect(await roto.leer("x")).toBeNull();
    await expect(roto.guardar("x", 1, 60)).resolves.toBeUndefined();
    error.mockRestore();
  });

  it("Redis cuenta, pone vencimiento la primera vez y deja pasar si falla", async () => {
    const usos = new Map<string, number>();
    const vencimientos: string[] = [];
    const redis = { incr: async (clave: string) => (usos.set(clave, (usos.get(clave) ?? 0) + 1), usos.get(clave) as number), expire: async (clave: string) => void vencimientos.push(clave) };
    const limite = new LimiteConsultasRedis(redis as never);
    expect(await limite.contar("c", 2, 60)).toBe(true);
    expect(await limite.contar("c", 2, 60)).toBe(true);
    expect(await limite.contar("c", 2, 60)).toBe(false);
    expect(vencimientos).toEqual(["c"]);

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await new LimiteConsultasRedis({ incr: async () => Promise.reject(new Error("caído")) } as never).contar("c", 1, 60)).toBe(true);
    error.mockRestore();
  });
});

describe("consultar DNI y RUC", () => {
  const cajero = { usuarioId: "u1", rol: "cajero" as const };

  it("la segunda consulta sale de la caché, sin salir afuera ni gastar el límite", async () => {
    const { deps, externos } = crearDobles();
    expect(await consultarDni(PERSONA.numero, cajero, deps)).toEqual(PERSONA);
    expect(await consultarDni(PERSONA.numero, cajero, deps)).toEqual(PERSONA);
    expect(await consultarRuc(CONTRIBUYENTE.numero, cajero, deps)).toEqual(CONTRIBUYENTE);
    expect(externos.estado.pedidos).toEqual([`dni:${PERSONA.numero}`, `ruc:${CONTRIBUYENTE.numero}`]);
  });

  it("si nadie lo conoce avisa que se escriba a mano y no lo guarda", async () => {
    const { deps, externos } = crearDobles();
    await expect(consultarDni("11111111", cajero, deps)).rejects.toMatchObject({ codigo: "documento_no_encontrado" });
    await expect(consultarDni("11111111", cajero, deps)).rejects.toMatchObject({ codigo: "documento_no_encontrado" });
    expect(externos.estado.pedidos).toHaveLength(2);
  });

  it("solo el Admin de empresa pide la ficha completa; a los demás se les da nombres y apellidos", async () => {
    const { deps, externos } = crearDobles();
    expect(await consultarDni(PERSONA.numero, { usuarioId: "a1", rol: "admin_empresa" }, deps, true)).toMatchObject({ fuente: "Factiliza", sexo: "M", distrito: "Ayacucho" });
    expect(await consultarDni(PERSONA.numero, cajero, deps, true)).toMatchObject({ fuente: "Decolecta", sexo: null });
    expect(externos.estado.pedidos).toEqual([`dni-completo:${PERSONA.numero}`, `dni:${PERSONA.numero}`]);
  });

  it("el cliente tiene 5 consultas al día; el personal 100", async () => {
    const { deps } = crearDobles();
    const cliente = { usuarioId: "c1", rol: "cliente" as const };
    for (let i = 0; i < 5; i += 1) await expect(consultarDni(`1000000${i}`, cliente, deps)).rejects.toMatchObject({ codigo: "documento_no_encontrado" });
    await expect(consultarDni("10000009", cliente, deps)).rejects.toMatchObject({ codigo: "limite_consultas" });
    await expect(consultarDni("10000009", cajero, deps)).rejects.toMatchObject({ codigo: "documento_no_encontrado" });
  });
});

describe("clima del día (RF-RES-08)", () => {
  async function conUbicacion(latitud: number | null) {
    const dobles = crearDobles();
    const empresa = await dobles.empresaActiva();
    const vista = await obtenerVistaPublica(empresa, dobles.deps);
    await dobles.deps.cachePublica.guardar(empresa.id, { ...vista, latitud, longitud: latitud === null ? null : -74.22 });
    return { ...dobles, empresa };
  }
  const manana = sumarDias(hoyEnLima(new Date()), 1);

  it("devuelve las horas y la segunda vez sale de la caché", async () => {
    const { deps, empresa, externos } = await conUbicacion(-13.16);
    expect((await climaDelDia(manana, empresa, deps)).horas).toHaveLength(2);
    await climaDelDia(manana, empresa, deps);
    expect(externos.estado.pedidosClima).toBe(1);
  });

  it("sin ubicación, en el pasado o a más de 16 días no consulta", async () => {
    const { deps, empresa, externos } = await conUbicacion(null);
    expect(await climaDelDia(manana, empresa, deps)).toEqual({ fecha: manana, horas: [] });
    expect((await climaDelDia(sumarDias(manana, -2), empresa, deps)).horas).toEqual([]);
    expect((await climaDelDia(sumarDias(manana, 16), empresa, deps)).horas).toEqual([]);
    expect(externos.estado.pedidosClima).toBe(0);
  });

  it("si Open-Meteo falla responde sin horas", async () => {
    const { deps, empresa, externos } = await conUbicacion(-13.16);
    externos.estado.climaFalla = true;
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await climaDelDia(manana, empresa, deps)).horas).toEqual([]);
    aviso.mockRestore();
  });
});

describe("rutas", () => {
  it("DNI y RUC responden con el formato común; números inválidos dan 422", async () => {
    const { cookies, pedir } = await crearEntorno();
    const dni = await pedir({ metodo: "GET", ruta: `/api/consultas/dni/${PERSONA.numero}`, permitidos: [] }, cookies.cajero);
    expect(await dni.json()).toEqual(PERSONA);
    const completo = await pedir({ metodo: "GET", ruta: `/api/consultas/dni/${PERSONA.numero}?completo=si`, permitidos: [] }, cookies.admin);
    expect(await completo.json()).toMatchObject({ fuente: "Factiliza", fechaNacimiento: "1990-05-20" });
    expect(dni.headers.get("cache-control")).toBe("private, no-store");
    expect((await pedir({ metodo: "GET", ruta: `/api/consultas/ruc/${CONTRIBUYENTE.numero}`, permitidos: [] }, cookies.cajero)).status).toBe(200);
    expect((await pedir({ metodo: "GET", ruta: "/api/consultas/ruc/20131312956", permitidos: [] }, cookies.cajero)).status).toBe(422);
    expect((await pedir({ metodo: "GET", ruta: "/api/consultas/dni/1234", permitidos: [] }, cookies.cajero)).status).toBe(422);
    expect((await pedir({ metodo: "GET", ruta: "/api/consultas/dni/11111111", permitidos: [] }, cookies.cajero)).status).toBe(404);
  });

  it("el clima es público y se guarda un rato en el navegador", async () => {
    const { pedir, cookies } = await crearEntorno();
    const respuesta = await pedir({ metodo: "GET", ruta: `/api/publico/clima?fecha=${sumarDias(hoyEnLima(new Date()), 1)}`, permitidos: [] }, cookies.visitante);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toBe("public, max-age=900");
  });
});

probarMatriz("quién puede consultar DNI y RUC", [
  { metodo: "GET", ruta: `/api/consultas/dni/${PERSONA.numero}`, permitidos: ["cliente", "garitero", "cajero", "admin"] },
  { metodo: "GET", ruta: `/api/consultas/ruc/${CONTRIBUYENTE.numero}`, permitidos: ["cajero", "admin"] },
]);
