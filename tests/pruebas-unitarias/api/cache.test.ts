import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { RepositorioEmpresas } from "../../../apps/api/src/application/puertos/empresas";
import type { Empresa } from "../../../apps/api/src/domain/empresa/empresa";
import { EmpresasConMemoria } from "../../../apps/api/src/infrastructure/cache/empresas-con-memoria";
import { MemoriaConVencimiento } from "../../../apps/api/src/infrastructure/cache/memoria";
import { almacenDeCloudflare, cacheDelBorde, type AlmacenBorde } from "../../../apps/api/src/interface/http/cache-borde";

/** 016: caché 3 de la arquitectura (memoria del Worker y caché del borde). */

describe("memoria del Worker", () => {
  it("guarda con vencimiento, recuerda los null y respeta el tope", () => {
    let ahora = 0;
    const memoria = new MemoriaConVencimiento<number | null>(1000, 2, () => ahora);
    memoria.guardar("a", 1);
    memoria.guardar("b", null);
    expect(memoria.leer("a")).toBe(1);
    expect(memoria.leer("b")).toBeNull();
    expect(memoria.leer("c")).toBeUndefined();

    memoria.guardar("c", 3);
    expect(memoria.cantidad).toBe(2);
    expect(memoria.leer("a")).toBeUndefined();

    memoria.guardar("c", 4);
    expect(memoria.leer("c")).toBe(4);
    ahora = 1000;
    expect(memoria.leer("c")).toBeUndefined();

    memoria.guardar("d", 5);
    memoria.olvidarSi((valor) => valor === 5);
    expect(memoria.leer("d")).toBeUndefined();
    memoria.guardar("e", 6);
    memoria.olvidar("e");
    expect(memoria.leer("e")).toBeUndefined();
  });
});

describe("empresa del subdominio en memoria", () => {
  const empresa = (subdominio: string, estado: Empresa["estado"] = "activa") => ({ id: `id-${subdominio}`, subdominio, estado }) as Empresa;

  function preparar() {
    const guardadas = new Map<string, Empresa>([["canchas", empresa("canchas")]]);
    let consultas = 0;
    const base = {
      listar: async () => [...guardadas.values()],
      buscarPorId: async (id: string) => [...guardadas.values()].find((e) => e.id === id) ?? null,
      buscarPorSubdominio: async (subdominio: string) => (consultas++, guardadas.get(subdominio) ?? null),
      crear: async (datos: { subdominio: string }) => {
        const nueva = empresa(datos.subdominio);
        guardadas.set(nueva.subdominio, nueva);
        return nueva;
      },
      actualizar: async (id: string, cambios: { subdominio?: string }) => {
        const actual = [...guardadas.values()].find((e) => e.id === id)!;
        guardadas.delete(actual.subdominio);
        const cambiada = { ...actual, ...cambios } as Empresa;
        guardadas.set(cambiada.subdominio, cambiada);
        return cambiada;
      },
      cambiarEstado: async (id: string, estado: Empresa["estado"]) => {
        const actual = [...guardadas.values()].find((e) => e.id === id)!;
        const cambiada = { ...actual, estado };
        guardadas.set(cambiada.subdominio, cambiada);
        return cambiada;
      },
      actualizarMarca: async (id: string) => [...guardadas.values()].find((e) => e.id === id)!,
    } as unknown as RepositorioEmpresas;
    const empresas = new EmpresasConMemoria(base, new MemoriaConVencimiento(15_000));
    return { empresas, consultas: () => consultas };
  }

  it("la segunda búsqueda del mismo subdominio no va a la base, ni si no existe", async () => {
    const { empresas, consultas } = preparar();
    expect(await empresas.buscarPorSubdominio("canchas")).toMatchObject({ estado: "activa" });
    await empresas.buscarPorSubdominio("canchas");
    expect(await empresas.buscarPorSubdominio("inventado")).toBeNull();
    await empresas.buscarPorSubdominio("inventado");
    expect(consultas()).toBe(2);
    expect(await empresas.listar()).toHaveLength(1);
    expect(await empresas.buscarPorId("id-canchas")).toMatchObject({ subdominio: "canchas" });
  });

  it("al suspender, editar, cambiar la marca o crear, se olvida al instante", async () => {
    const { empresas, consultas } = preparar();
    await empresas.buscarPorSubdominio("canchas");
    await empresas.cambiarEstado("id-canchas", "suspendida");
    expect(await empresas.buscarPorSubdominio("canchas")).toMatchObject({ estado: "suspendida" });

    await empresas.actualizar("id-canchas", { subdominio: "lima" } as never);
    expect(await empresas.buscarPorSubdominio("canchas")).toBeNull();
    expect(await empresas.buscarPorSubdominio("lima")).toMatchObject({ id: "id-canchas" });

    await empresas.actualizarMarca("id-canchas", { nombre: "Lima" });
    await empresas.buscarPorSubdominio("lima");

    expect(await empresas.buscarPorSubdominio("nueva")).toBeNull();
    await empresas.crear({ subdominio: "nueva" } as never);
    expect(await empresas.buscarPorSubdominio("nueva")).toMatchObject({ subdominio: "nueva" });
    expect(consultas()).toBe(7);
  });
});

describe("caché del borde", () => {
  function almacenFalso() {
    const guardadas = new Map<string, Response>();
    const almacen: AlmacenBorde = {
      match: async (pedido) => guardadas.get(pedido.url)?.clone(),
      put: async (pedido, respuesta) => void guardadas.set(pedido.url, respuesta),
    };
    return { almacen, guardadas };
  }

  function app(almacen: AlmacenBorde | null) {
    let llamadas = 0;
    const hono = new Hono();
    hono.use("/foto/*", cacheDelBorde((c) => (c.req.path.endsWith("sin-clave") ? null : c.req.path.slice(1)), 60, () => almacen));
    hono.get("/foto/ok", (c) => (llamadas++, c.text("imagen")));
    hono.get("/foto/sin-clave", (c) => (llamadas++, c.text("imagen")));
    hono.get("/foto/falta", (c) => (llamadas++, c.text("no", 404)));
    hono.get("/foto/cookie", (c) => (llamadas++, c.header("set-cookie", "a=1"), c.text("privado")));
    return { hono, llamadas: () => llamadas };
  }

  it("la segunda petición sale del borde con x-cache HIT y se guarda con su duración", async () => {
    const { almacen, guardadas } = almacenFalso();
    const { hono, llamadas } = app(almacen);

    const primera = await hono.request("/foto/ok");
    expect(primera.headers.get("x-cache")).toBe("MISS");
    expect(guardadas.get("https://cache.pichangaflow.interno/foto/ok")?.headers.get("cache-control")).toBe("public, max-age=60");

    const segunda = await hono.request("/foto/ok");
    expect(segunda.headers.get("x-cache")).toBe("HIT");
    expect(await segunda.text()).toBe("imagen");
    expect(llamadas()).toBe(1);
  });

  it("no guarda errores, respuestas con cookie, sin clave ni sin caché disponible", async () => {
    const { almacen, guardadas } = almacenFalso();
    const { hono } = app(almacen);
    await hono.request("/foto/falta");
    await hono.request("/foto/cookie");
    await hono.request("/foto/sin-clave");
    expect(guardadas.size).toBe(0);

    const sinCache = app(null);
    expect((await sinCache.hono.request("/foto/ok")).headers.get("x-cache")).toBe("MISS");
    await sinCache.hono.request("/foto/ok");
    expect(sinCache.llamadas()).toBe(2);
  });

  it("fuera de Cloudflare no hay caché del borde", () => {
    expect(almacenDeCloudflare()).toBeNull();
  });
});
