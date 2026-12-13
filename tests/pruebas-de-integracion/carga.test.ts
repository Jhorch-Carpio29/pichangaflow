import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { limpiarCarga, prepararCarga, revisarCarga } from "../../apps/api/scripts/carga-datos";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { TokensSeguros } from "../../apps/api/src/infrastructure/seguridad/tokens";

/** 018: el script de la prueba de carga prepara, revisa y limpia sin tocar otros complejos. */

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pfprueba_ctl_carga_${sufijo}`;
const baseEmpresa = `pfprueba_carga_${sufijo}`;
const SUBDOMINIO = `carga-${sufijo}`;
const EMPRESA = crypto.randomUUID();

describe("script de la prueba de carga", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  const cadenaControl = () => cadenaParaBase(cadenaServidor, baseControl);

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");
    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    await servidor.unsafe(`create database "${baseEmpresa}"`);
    control = abrirConexion(cadenaControl());
    empresa = abrirConexion(cadenaParaBase(cadenaServidor, baseEmpresa));
    await migrarBaseControl(control);
    await control`
      insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
      select ${EMPRESA}, 'Complejo de carga', '20999999993', ${SUBDOMINIO}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);
  });

  afterAll(async () => {
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("solo acepta complejos de prueba", async () => {
    await expect(prepararCarga(control, "canchaslima", 1)).rejects.toThrow("carga");
    await expect(prepararCarga(control, "carga-no-existe", 1)).rejects.toThrow("No existe");
    await expect(prepararCarga(control, SUBDOMINIO, 0)).rejects.toThrow("1 a 1000");
  });

  it("crea clientes con sesión válida, revisa sin cruces y limpia todo", async () => {
    const sesiones = await prepararCarga(control, SUBDOMINIO, 3);
    expect(sesiones).toHaveLength(3);

    const huella = await new TokensSeguros().huella(sesiones[0]!);
    const [sesion] = await control<{ ambito: string; correo_confirmado: boolean; usuario_id: string }[]>`
      select s.ambito, u.correo_confirmado, s.usuario_id from sesion s join usuario u on u.id = s.usuario_id where s.hash_token = ${huella}
    `;
    expect(sesion).toMatchObject({ ambito: SUBDOMINIO, correo_confirmado: true });

    // Repetir no duplica clientes.
    await prepararCarga(control, SUBDOMINIO, 3);
    expect((await control`select id from usuario where correo like '%@carga.pichangaflow.test'`).length).toBe(3);

    // Una reserva de un cliente de prueba.
    await empresa.begin(async (tx) => {
      await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
      const [cancha] = await tx<{ id: string }[]>`insert into cancha (nombre, deporte, superficie, techada, capacidad) values ('Uno', 'futbol', 'grass_sintetico', false, 14) returning id`;
      await tx`
        insert into reserva (cancha_id, rango, turnos, monto, estado, vence_en, usuario_id, cliente_nombre, cliente_correo)
        values (${cancha!.id}, tstzrange(now() + interval '1 day', now() + interval '1 day 1 hour'), 1, 6000, 'separada', now() + interval '10 minutes', ${sesion!.usuario_id}, 'Cliente de carga 1', 'cliente-1@carga.pichangaflow.test')
      `;
    });

    expect(await revisarCarga(control, cadenaControl(), SUBDOMINIO)).toEqual({ estados: [{ estado: "separada", total: 1 }], cruces: 0 });

    expect(await limpiarCarga(control, cadenaControl(), SUBDOMINIO)).toEqual({ reservas: 1, usuarios: 3 });
    expect(await control`select 1 from usuario where correo like '%@carga.pichangaflow.test'`).toHaveLength(0);
    expect(await control`select 1 from sesion where ambito = ${SUBDOMINIO}`).toHaveLength(0);
    expect(await empresa`select 1 from reserva`).toHaveLength(0);
  });
});
