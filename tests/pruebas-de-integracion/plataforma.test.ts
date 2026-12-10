import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { periodoDelPago } from "../../apps/api/src/domain/plataforma/plataforma";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { migrarBaseControl } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { UsoChatbotPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-chatbot";
import { PlataformaPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-plataforma";
import { PlanesPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorios-empresas";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_plat_${sufijo}`;
const EMPRESA = crypto.randomUUID();
const HOY = "2026-12-09";

describe("panel global con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  const plataforma = () => new PlataformaPostgres(drizzle(control));

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");
    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    control = abrirConexion(cadenaParaBase(cadenaServidor, baseControl));
    await migrarBaseControl(control);
    // Solo vive en la base de control: el panel global nunca abre la base de la empresa.
    await control`
      insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
      select ${EMPRESA}, 'plataforma', '20999999971', ${`plataforma-${sufijo}`}, 'activa', id, ${`pfprueba_plat_${sufijo}`} from plan where nombre = 'Básico'
    `;
  });

  afterAll(async () => {
    await control?.end({ timeout: 5 });
    await servidor?.unsafe(`drop database if exists "${baseControl}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("50 reservas y 50 ventas a la vez se cuentan exactas, con el chatbot del día (SC-002)", async () => {
    await Promise.all(Array.from({ length: 50 }, (_, vez) => plataforma().sumarActividad(EMPRESA, HOY, vez % 2 === 0 ? { reservas: 1 } : { ventas: 250 })));
    await Promise.all(Array.from({ length: 50 }, (_, vez) => plataforma().sumarActividad(EMPRESA, HOY, vez % 2 === 0 ? { ventas: 250 } : { reservas: 1 })));
    await plataforma().sumarActividad(EMPRESA, "2026-12-01", { reservas: 3 });
    await plataforma().sumarActividad(EMPRESA, "2026-11-30", { reservas: 99 });
    await new UsoChatbotPostgres(drizzle(control)).contar(EMPRESA, "u:ana", HOY, { porPersona: 30, porEmpresa: 300 });

    const [fila] = (await plataforma().actividad(HOY, "2026-12-01")).filter(({ id }) => id === EMPRESA);
    expect(fila?.hoy).toEqual({ reservas: 50, ventas: 12500, mensajes: 1 });
    expect(fila?.mes).toEqual({ reservas: 53, ventas: 12500, mensajes: 1 });
  });

  it("pagos a la vez corren el vencimiento sin perder meses", async () => {
    // Sin usuario: la columna admite nulo (por ejemplo, si la cuenta se eliminó).
    const pagarBien = () => plataforma().registrarPago({ empresaId: EMPRESA, monto: 9900, meses: 1, medio: "yape", registradoPor: null as unknown as string }, (pagadaHasta) => periodoDelPago(pagadaHasta, HOY, 1));
    await Promise.all([pagarBien(), pagarBien(), pagarBien()]);
    const [suscripcion] = (await plataforma().suscripciones()).filter(({ empresaId }) => empresaId === EMPRESA);
    expect(suscripcion?.pagadaHasta).toBe("2027-03-09");
    expect(await plataforma().pagos(EMPRESA)).toHaveLength(3);
    expect(await plataforma().registrarPago({ empresaId: crypto.randomUUID(), monto: 0, meses: 1, medio: "otro", registradoPor: null as unknown as string }, () => ({ desde: HOY, hasta: HOY }))).toBeNull();
  });

  it("el aviso de vencimiento se marca una sola vez", async () => {
    await control`update empresa set pagada_hasta = '2026-12-16' where id = ${EMPRESA}`;
    expect((await plataforma().vencenEl("2026-12-16")).map(({ empresaId }) => empresaId)).toEqual([EMPRESA]);
    const marcas = await Promise.all([plataforma().marcarAvisada(EMPRESA, "2026-12-16"), plataforma().marcarAvisada(EMPRESA, "2026-12-16")]);
    expect(marcas.filter(Boolean)).toHaveLength(1);
    expect(await plataforma().vencenEl("2026-12-16")).toEqual([]);
  });

  it("los planes tienen nombre único y la auditoría global se lee por grupo", async () => {
    const planes = new PlanesPostgres(drizzle(control));
    const plan = await planes.crear({ nombre: "Inicial", precioMensual: 4900, maxCanchas: 1, maxPersonal: 2 });
    await expect(planes.crear({ nombre: "Inicial", precioMensual: 0, maxCanchas: 1, maxPersonal: 1 })).rejects.toMatchObject({ codigo: "plan_duplicado" });
    expect(await planes.editar(plan.id, { nombre: "Inicial", precioMensual: 5900, maxCanchas: 2, maxPersonal: 2 })).toMatchObject({ precioMensual: 5900 });
    expect((await planes.listar()).map(({ nombre }) => nombre)).toContain("Inicial");

    await control`insert into auditoria_global (accion, despues) values ('empresa.alta_fallida', '{"nombre": "Rota"}'), ('plan.crear', null)`;
    const registros = await plataforma().auditoria({ acciones: ["plan.crear"], desde: null, hasta: null, antesDe: null, tamano: 10 });
    expect(registros.map(({ accion }) => accion)).toEqual(["plan.crear"]);
    expect((await plataforma().altasFallidas(new Date(Date.now() - 60_000)))[0]?.empresa).toBe("Rota");
  });
});
