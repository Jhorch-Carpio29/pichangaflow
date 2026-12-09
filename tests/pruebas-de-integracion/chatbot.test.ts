import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { ConocimientoPostgres, UsoChatbotPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-chatbot";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_bot_${sufijo}`;
const baseEmpresa = `pfprueba_bot_${sufijo}`;
const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const HOY = "2026-12-09";

describe("chatbot con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  const uso = () => new UsoChatbotPostgres(drizzle(control));
  const conocimiento = (empresaId = EMPRESA) => new ConocimientoPostgres(conexiones.base(baseEmpresa), empresaId);

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");
    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    await servidor.unsafe(`create database "${baseEmpresa}"`);
    control = abrirConexion(cadenaParaBase(cadenaServidor, baseControl));
    empresa = abrirConexion(cadenaParaBase(cadenaServidor, baseEmpresa));
    await migrarBaseControl(control);
    for (const [id, nombre, ruc] of [[EMPRESA, "bot", "20999999981"], [OTRA, "otro", "20999999982"]] as const) {
      await control`
        -- OTRA solo existe en la base de control (para el uso y la RLS); su nombre de base no se crea.
        insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
        select ${id}, ${nombre}, ${ruc}, ${`${nombre}-${sufijo}`}, 'activa', id, ${id === EMPRESA ? baseEmpresa : `${baseEmpresa}_otra`} from plan limit 1
      `;
    }
    await migrarBaseEmpresa(empresa, control, EMPRESA);
    conexiones = new ConexionesDeEmpresa(cadenaServidor);
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("40 mensajes a la vez de una persona: se cuentan 30 exactos (SC-004)", async () => {
    const limites = { porPersona: 30, porEmpresa: 300 };
    const resultados = await Promise.all(Array.from({ length: 40 }, () => uso().contar(EMPRESA, "u:ana", HOY, limites)));
    expect(resultados.filter((resultado) => resultado === "ok")).toHaveLength(30);
    expect(resultados.filter((resultado) => resultado === "persona")).toHaveLength(10);
    expect(await uso().usados(EMPRESA, "u:ana", HOY)).toBe(30);
    expect(await uso().usados(EMPRESA, "*", HOY)).toBe(30);
    // Al día siguiente vuelve a empezar.
    expect(await uso().contar(EMPRESA, "u:ana", "2026-12-10", limites)).toBe("ok");
  });

  it("el tope del complejo corta a todos sin gastar el cupo de la persona", async () => {
    const limites = { porPersona: 30, porEmpresa: 5 };
    const resultados = await Promise.all(["ip:a", "ip:b", "ip:c"].flatMap((quien) => Array.from({ length: 3 }, () => uso().contar(OTRA, quien, HOY, limites))));
    expect(resultados.filter((resultado) => resultado === "ok")).toHaveLength(5);
    expect(resultados.filter((resultado) => resultado === "empresa")).toHaveLength(4);
    const porPersona = await Promise.all(["ip:a", "ip:b", "ip:c"].map((quien) => uso().usados(OTRA, quien, HOY)));
    expect(porPersona.reduce((total, usados) => total + usados, 0)).toBe(5);
  });

  it("las fichas se guardan, se editan y otra empresa no las ve (RLS)", async () => {
    const ficha = await conocimiento().crear({ titulo: "Duchas", texto: "Sí, con agua caliente." });
    expect(await conocimiento().contar()).toBe(1);

    expect(await conocimiento().actualizar(ficha.id, { titulo: "Duchas", texto: "Solo agua fría." })).toMatchObject({ texto: "Solo agua fría." });
    expect(await conocimiento().listar()).toEqual([expect.objectContaining({ id: ficha.id, texto: "Solo agua fría." })]);

    expect(await conocimiento(OTRA).listar()).toEqual([]);
    expect(await conocimiento(OTRA).actualizar(ficha.id, { titulo: "x", texto: "y" })).toBeNull();
    expect(await conocimiento(OTRA).borrar(ficha.id)).toBe(false);

    expect(await conocimiento().borrar(ficha.id)).toBe(true);
    expect(await conocimiento().contar()).toBe(0);
  });
});
