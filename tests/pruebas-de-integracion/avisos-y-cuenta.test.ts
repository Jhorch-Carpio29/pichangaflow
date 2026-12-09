import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa, enEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { anotarClientes, migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { AvisosPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-avisos";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { ClientePostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-cliente";
import { CuentaPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-cuenta";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_avi_${sufijo}`;
const baseEmpresa = `pfprueba_avi_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const ANA = crypto.randomUUID();
const BETO = crypto.randomUUID();
const CAJERO = crypto.randomUUID();
const JEFE = crypto.randomUUID();
const HORA = 60 * 60 * 1000;

describe("campana y cuenta del cliente con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  let cancha: string;
  const avisos = (empresaId = EMPRESA) => new AvisosPostgres(conexiones.base(baseEmpresa), empresaId);
  const cliente = () => new ClientePostgres(conexiones.base(baseEmpresa), EMPRESA);
  const cuenta = () => new CuentaPostgres(drizzle(control));
  const ejecutar = <Fila>(consulta: ReturnType<typeof sql>) => enEmpresa(conexiones.base(baseEmpresa), EMPRESA, async (tx) => (await tx.execute(consulta)) as unknown as Fila[]);
  const reserva = async (usuario: string, inicio: Date, estado = "pagada", correo = "ana@ejemplo.pe") => {
    const [fila] = await ejecutar<{ id: string }>(sql`
      insert into reserva (cancha_id, rango, turnos, monto, estado, cliente_nombre, cliente_correo, origen, usuario_id)
      values (${cancha}, tstzrange(${inicio.toISOString()}::timestamptz, ${new Date(inicio.getTime() + HORA).toISOString()}::timestamptz), 1, 9000, ${estado}, 'Ana Torres', ${correo}, 'web', ${usuario})
      returning id`);
    return (fila as { id: string }).id;
  };

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");
    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    await servidor.unsafe(`create database "${baseEmpresa}"`);
    control = abrirConexion(cadenaParaBase(cadenaServidor, baseControl));
    empresa = abrirConexion(cadenaParaBase(cadenaServidor, baseEmpresa));
    await migrarBaseControl(control);
    await control`
      insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
      select ${EMPRESA}, 'Avisos Prueba', '20999999994', ${`avisos-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    for (const [id, correo] of [[ANA, "ana"], [BETO, "beto"], [CAJERO, "caja"], [JEFE, "jefe"]] as const) {
      await control`insert into usuario (id, correo, hash_clave, nombre) values (${id}, ${`${correo}-${sufijo}@ejemplo.pe`}, 'hash', ${correo})`;
    }
    await migrarBaseEmpresa(empresa, control, EMPRESA);
    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    cancha = (await new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA).crear({ nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, { x: 20, y: 20, giro: 0 })).id;
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("cada uno ve lo suyo y lee por su cuenta; otra empresa no ve nada (RLS)", async () => {
    await avisos().crear({ destino: { rol: "caja" }, tipo: "pago.por_verificar", texto: "Nuevo pago por verificar", enlace: "/panel/pagos" });
    await avisos().crear({ destino: { rol: "admin" }, tipo: "stock.bajo", texto: "Agua llegó a su stock mínimo", enlace: "/panel/inventario" });
    await avisos().crear({ destino: { usuarioId: ANA }, tipo: "pago.confirmado", texto: "Confirmamos tu pago", enlace: "/cuenta/reservas" });
    const cajero = { usuarioId: CAJERO, roles: ["caja" as const] };
    const jefe = { usuarioId: JEFE, roles: ["caja" as const, "admin" as const] };

    expect((await avisos().listar(cajero, { limite: 10 })).map(({ tipo }) => tipo)).toEqual(["pago.por_verificar"]);
    expect((await avisos().listar(jefe, { limite: 10 })).map(({ tipo }) => tipo)).toEqual(["stock.bajo", "pago.por_verificar"]);
    expect((await avisos().listar({ usuarioId: ANA, roles: [] }, { limite: 10 })).map(({ tipo }) => tipo)).toEqual(["pago.confirmado"]);
    expect(await avisos().listar({ usuarioId: BETO, roles: [] }, { limite: 10 })).toEqual([]);
    expect(await avisos(OTRA).listar(jefe, { limite: 10 })).toEqual([]);

    const [deCaja] = await avisos().listar(cajero, { limite: 1 });
    await avisos().marcarLeido(cajero, deCaja?.id as number);
    await avisos().marcarLeido({ usuarioId: BETO, roles: [] }, deCaja?.id as number);
    expect(await avisos().contarSinLeer(cajero, 100)).toBe(0);
    expect(await avisos().contarSinLeer(jefe, 100)).toBe(2);
    expect(await avisos().contarSinLeer({ usuarioId: BETO, roles: [] }, 100)).toBe(0);

    await avisos().marcarTodo(jefe, new Date());
    expect(await avisos().contarSinLeer(jefe, 100)).toBe(0);
    expect(await avisos().contarSinLeer({ usuarioId: ANA, roles: [] }, 100)).toBe(1);
    expect(await avisos().contarSinLeer(jefe, 1)).toBe(0);
  });

  it("con 10 000 avisos, contar y listar tardan menos de 1 s", async () => {
    await ejecutar(sql`
      insert into aviso (para_rol, tipo, texto, enlace)
      select 'caja', 'pago.por_verificar', 'Pago ' || n, '/panel/pagos' from generate_series(1, 10000) n`);
    const jefe = { usuarioId: JEFE, roles: ["caja" as const, "admin" as const] };
    const cronometrar = async <T>(trabajo: () => Promise<T>) => {
      const inicio = performance.now();
      const resultado = await trabajo();
      return { resultado, ms: performance.now() - inicio };
    };
    await avisos().contarSinLeer(jefe, 100); // calienta la conexión
    const contar = await cronometrar(() => avisos().contarSinLeer(jefe, 100));
    const listar = await cronometrar(() => avisos().listar(jefe, { limite: 21 }));
    expect(contar.resultado).toBe(100);
    expect(listar.resultado).toHaveLength(21);
    expect(Math.max(contar.ms, listar.ms)).toBeLessThan(1000);
    await ejecutar(sql`delete from aviso where texto like 'Pago %'`);
  });

  it("el recordatorio sale una sola vez, y otra vez si se reprograma", async () => {
    const ahora = new Date();
    const id = await reserva(ANA, new Date(ahora.getTime() + 90 * 60_000));
    await reserva(ANA, new Date(ahora.getTime() + 90 * 60_000 + 2 * HORA), "separada");
    const desde = new Date(ahora.getTime() + 15 * 60_000);
    const hasta = new Date(ahora.getTime() + 2 * HORA);

    const [turno, ...resto] = await Promise.all([avisos().tomarPorRecordar(desde, hasta), avisos().tomarPorRecordar(desde, hasta)]).then((listas) => listas.flat());
    expect(resto).toEqual([]);
    expect(turno).toMatchObject({ reservaId: id, usuarioId: ANA, correo: "ana@ejemplo.pe", cancha: "Uno" });

    const nuevoInicio = new Date(ahora.getTime() + 100 * 60_000);
    await ejecutar(sql`update reserva set rango = tstzrange(${nuevoInicio.toISOString()}::timestamptz, ${new Date(nuevoInicio.getTime() + HORA).toISOString()}::timestamptz) where id = ${id}`);
    expect((await avisos().tomarPorRecordar(desde, hasta)).map(({ reservaId }) => reservaId)).toEqual([id]);
  });

  it("historial con cursor, pendientes y relleno de cliente_empresa sin duplicar", async () => {
    const viejas = [];
    for (let i = 1; i <= 3; i++) viejas.push(await reserva(BETO, new Date(Date.UTC(2025, 0, i, 20)), "pagada", "beto@ejemplo.pe"));

    const primera = await cliente().historial(BETO, { limite: 2 });
    expect(primera.map(({ id }) => id)).toEqual([viejas[2], viejas[1]]);
    const ultima = primera.at(-1) as (typeof primera)[number];
    expect((await cliente().historial(BETO, { limite: 2, antesDe: { inicio: ultima.inicio, id: ultima.id } })).map(({ id }) => id)).toEqual([viejas[0]]);
    expect(await cliente().historial(BETO, { limite: 5, anio: 2024 })).toEqual([]);
    expect(await cliente().pendientes(BETO, new Date())).toEqual([]);
    expect((await cliente().pendientes(ANA, new Date())).length).toBeGreaterThan(0);

    expect(await anotarClientes(empresa, control, EMPRESA)).toBe(2);
    expect(await anotarClientes(empresa, control, EMPRESA)).toBe(0);
    expect((await cuenta().complejos(BETO)).map(({ empresaId }) => empresaId)).toEqual([EMPRESA]);
  });

  it("eliminar deja las reservas anónimas, borra sus avisos y libera el correo", async () => {
    await avisos().crear({ destino: { usuarioId: BETO }, tipo: "pago.confirmado", texto: "Confirmamos tu pago", enlace: "/cuenta/reservas" });
    await cuenta().marcarFavorito(BETO, EMPRESA, true, new Date());

    await cliente().anonimizar(BETO, "Cliente eliminado");
    await cuenta().eliminar(BETO, `eliminado-${BETO}@pichangaflow.invalid`, new Date());

    const filas = await ejecutar<{ cliente_nombre: string; cliente_correo: string | null }>(sql`select cliente_nombre, cliente_correo from reserva where usuario_id = ${BETO}`);
    expect(filas).toHaveLength(3);
    expect(filas.every(({ cliente_nombre, cliente_correo }) => cliente_nombre === "Cliente eliminado" && cliente_correo === null)).toBe(true);
    expect(await avisos().listar({ usuarioId: BETO, roles: [] }, { limite: 10 })).toEqual([]);
    expect(await cuenta().perfil(BETO)).toBeNull();
    expect(await cuenta().complejos(BETO)).toEqual([]);
    const [usuario] = await control<{ correo: string; hash_clave: string | null }[]>`select correo, hash_clave from usuario where id = ${BETO}`;
    expect(usuario).toEqual({ correo: `eliminado-${BETO}@pichangaflow.invalid`, hash_clave: null });
  });
});
