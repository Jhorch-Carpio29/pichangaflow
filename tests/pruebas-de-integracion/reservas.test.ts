import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NuevaReservaGuardada } from "../../apps/api/src/application/puertos/reservas";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { sql } from "drizzle-orm";
import { ConexionesDeEmpresa, enEmpresa, enUnaLectura } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { ReservasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-reservas";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pf_prueba_ctl_res_${sufijo}`;
const baseEmpresa = `pf_prueba_res_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const CLIENTE = { usuarioId: crypto.randomUUID(), nombre: "Ana Jugadora", correo: "ana@ejemplo.pe", celular: "987654321" };

const enMinutos = (minutos: number) => new Date(Date.now() + minutos * 60_000);
const turno = (dias: number, hora: number) => {
  const inicio = new Date(`2030-01-${String(10 + dias).padStart(2, "0")}T${String(hora).padStart(2, "0")}:00:00-05:00`);
  return { inicio, fin: new Date(inicio.getTime() + 60 * 60_000) };
};

describe("reservas con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  let canchaId: string;
  const reservas = () => new ReservasPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const nueva = (horario: { inicio: Date; fin: Date }, extra: Partial<NuevaReservaGuardada> = {}): NuevaReservaGuardada => ({
    canchaId,
    ...horario,
    turnos: 1,
    monto: 6000,
    venceEn: enMinutos(5),
    cliente: CLIENTE,
    ...extra,
  });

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
      select ${EMPRESA}, 'Canchas Prueba', '20999999992', ${`res-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);

    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    const cancha = await new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA).crear(
      { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 },
      { x: 20, y: 20, giro: 0 },
    );
    canchaId = cancha.id;
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("separa un turno y lo muestra como activo; otro cruzado choca", async () => {
    const separada = await reservas().separar(nueva(turno(0, 18)));

    expect(separada).toMatchObject({ estado: "separada", turnos: 1, monto: 6000, cliente: CLIENTE, pago: null, reprogramada: false });
    expect(await reservas().activasEntre(turno(0, 0).inicio, turno(1, 0).inicio)).toEqual([
      { canchaId, inicio: turno(0, 18).inicio, fin: turno(0, 18).fin, estado: "separada" },
    ]);

    const cruzado = { inicio: new Date(turno(0, 18).inicio.getTime() + 30 * 60_000), fin: new Date(turno(0, 19).fin) };
    await expect(reservas().separar(nueva(cruzado))).rejects.toMatchObject({ codigo: "turno_ocupado" });
  });

  it("50 separaciones simultáneas del mismo turno: solo una gana (SC-002)", async () => {
    // Cada intento con su propia conexión, para que de verdad compitan en la base.
    const grupos = Array.from({ length: 50 }, () => new ConexionesDeEmpresa(cadenaServidor));

    try {
      const resultados = await Promise.allSettled(
        grupos.map((grupo, indice) =>
          new ReservasPostgres(grupo.base(baseEmpresa), EMPRESA).separar(nueva(turno(1, 20), { cliente: { ...CLIENTE, usuarioId: crypto.randomUUID(), nombre: `Cliente ${indice}` } })),
        ),
      );

      const ganadoras = resultados.filter((resultado) => resultado.status === "fulfilled");
      const ocupados = resultados.filter((resultado) => resultado.status === "rejected" && (resultado.reason as { codigo?: string }).codigo === "turno_ocupado");

      // Si falla, el mensaje dice con qué error se cayeron las demás.
      const motivos = resultados.flatMap((resultado) => (resultado.status === "rejected" ? [String((resultado.reason as Error).message)] : []));
      expect(ganadoras).toHaveLength(1);
      expect(ocupados, [...new Set(motivos)].join(" | ")).toHaveLength(49);
      expect(await reservas().activasEntre(turno(1, 20).inicio, turno(1, 20).fin)).toHaveLength(1);
    } finally {
      await Promise.all(grupos.map((grupo) => grupo.cerrar()));
    }
  }, 120_000);

  it("una separación vencida no estorba: el turno se vuelve a tomar al instante", async () => {
    const vieja = await reservas().separar(nueva(turno(2, 18), { venceEn: enMinutos(-1) }));

    expect(await reservas().activasEntre(turno(2, 18).inicio, turno(2, 18).fin)).toEqual([]);
    expect(await reservas().registrarCaptura(vieja.id, { medio: "yape", monto: 6000, capturaClave: "c.webp", numeroOperacion: null }, CLIENTE.usuarioId)).toBeNull();

    await reservas().separar(nueva(turno(2, 18)));
    expect((await reservas().buscar(vieja.id))?.estado).toBe("vencida");
  });

  it("captura, confirmación y una segunda decisión que no hace nada", async () => {
    const separada = await reservas().separar(nueva(turno(3, 18)));
    expect(await reservas().separadasVigentesDe(CLIENTE.usuarioId)).toBeGreaterThan(0);

    const conCaptura = await reservas().registrarCaptura(separada.id, { medio: "plin", monto: 6000, capturaClave: "cap.webp", numeroOperacion: "123456" }, CLIENTE.usuarioId);
    expect(conCaptura).toMatchObject({ estado: "por_verificar", venceEn: null, pago: { medio: "plin", estado: "por_verificar", numeroOperacion: "123456" } });
    expect((await reservas().porVerificar()).map(({ id }) => id)).toContain(separada.id);

    const cajero = crypto.randomUUID();
    expect(await reservas().decidir(separada.id, { estado: "pagada", usuarioId: cajero, motivo: null })).toMatchObject({ estado: "pagada", pago: { estado: "confirmado", verificadoPor: cajero } });
    expect(await reservas().decidir(separada.id, { estado: "cancelada", usuarioId: cajero, motivo: "otra vez" })).toBeNull();
  });

  it("reprograma una sola vez y cancela con devolución pendiente", async () => {
    const separada = await reservas().separar(nueva(turno(4, 18)));
    await reservas().registrarCaptura(separada.id, { medio: "yape", monto: 6000, capturaClave: "c.webp", numeroOperacion: null }, CLIENTE.usuarioId);
    await reservas().decidir(separada.id, { estado: "pagada", usuarioId: CLIENTE.usuarioId, motivo: null });

    const movida = await reservas().reprogramar(separada.id, { canchaId, ...turno(4, 21), diferencia: 3000, usuarioId: CLIENTE.usuarioId });
    expect(movida).toMatchObject({ reprogramada: true, diferenciaPorCobrar: 3000, inicio: turno(4, 21).inicio });
    expect(await reservas().reprogramar(separada.id, { canchaId, ...turno(4, 22), diferencia: 0, usuarioId: CLIENTE.usuarioId })).toBeNull();

    const cancelada = await reservas().cancelar(separada.id, { usuarioId: CLIENTE.usuarioId, motivo: "No puedo ir", devolucion: 6000 });
    expect(cancelada).toMatchObject({ estado: "cancelada", motivo: "No puedo ir" });

    const [devolucion] = await empresa.begin(async (tx) => {
      await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
      return tx<{ monto: number; estado: string }[]>`select monto, estado from devolucion where reserva_id = ${separada.id}`;
    });
    expect(devolucion).toEqual({ monto: 6000, estado: "pendiente" });
  });

  it("la tarea de vencer libera todas las separaciones pasadas", async () => {
    await reservas().separar(nueva(turno(5, 18), { venceEn: enMinutos(-2) }));

    const vencidas = await reservas().vencerSeparaciones();
    expect(vencidas.map(({ inicio }) => inicio)).toContainEqual(turno(5, 18).inicio);
    expect(await reservas().vencerSeparaciones()).toEqual([]);
  });

  it("la agenda trae las reservas activas con su cliente", async () => {
    const agenda = await reservas().delRango(turno(3, 0).inicio, turno(4, 0).inicio);
    expect(agenda.map(({ cliente, estado }) => ({ nombre: cliente.nombre, estado }))).toEqual([{ nombre: "Ana Jugadora", estado: "pagada" }]);
  });

  it("una lectura agrupada usa una sola transacción y mantiene la RLS", async () => {
    const db = conexiones.base(baseEmpresa);
    const transaccion = () => enEmpresa(db, EMPRESA, async (tx) => (await tx.execute(sql`select txid_current()::text as id, current_user as rol`))[0]);

    const [primera, segunda, activas] = await enUnaLectura(db, EMPRESA, () =>
      Promise.all([transaccion(), transaccion(), reservas().activasEntre(turno(0, 0).inicio, turno(1, 0).inicio)]),
    );
    expect(primera).toEqual(segunda);
    expect(primera).toMatchObject({ rol: "pf_empresa" });
    expect(activas.length).toBeGreaterThan(0);

    // Otra empresa, aunque agrupe sus lecturas, sigue sin ver nada de esta.
    const intrusa = new ReservasPostgres(db, OTRA);
    expect(await enUnaLectura(db, OTRA, () => intrusa.activasEntre(turno(0, 0).inicio, turno(9, 0).inicio))).toEqual([]);
  });

  it("otra empresa no ve ni toca las reservas, y el historial es de solo inserción", async () => {
    expect(await new ReservasPostgres(conexiones.base(baseEmpresa), OTRA).activasEntre(turno(0, 0).inicio, turno(9, 0).inicio)).toEqual([]);

    await expect(
      empresa.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
        await tx`delete from reserva_historial`;
      }),
    ).rejects.toThrow("solo inserción");
  });
});
