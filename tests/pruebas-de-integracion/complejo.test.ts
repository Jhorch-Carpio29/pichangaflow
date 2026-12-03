import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { ComplejoPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-complejo";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pf_prueba_ctl_cfg_${sufijo}`;
const baseEmpresa = `pf_prueba_cfg_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const USUARIO = crypto.randomUUID();

const PERFIL = {
  nombre: "Canchas Prueba",
  descripcion: "Grass sintético",
  direccion: "Jr. Lima 100",
  latitud: -13.158812,
  longitud: -74.223214,
  telefono: null,
  whatsapp: "987654321",
  horarioAtencion: "8:00 a 23:00",
  servicios: ["cochera" as const],
};

describe("configuración del complejo con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  let repositorio: ComplejoPostgres;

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
      select ${EMPRESA}, 'Canchas Prueba', '20999999991', ${`cfg-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);

    // Como el aprovisionador: el complejo nace con la empresa fijada en la conexión.
    await empresa.begin(async (tx) => {
      await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
      await tx`insert into complejo (empresa_id, nombre) values (${EMPRESA}, 'Canchas Prueba')`;
    });

    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    repositorio = new ComplejoPostgres(conexiones.base(baseEmpresa), EMPRESA);
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("la migración 3 de control agrega el logo y los feriados nacionales", async () => {
    const columnas = await control<{ column_name: string }[]>`
      select column_name from information_schema.columns where table_name = 'empresa' and column_name = 'logo_clave'
    `;
    await control`insert into feriado_nacional (fecha, nombre) values ('2027-07-28', 'Fiestas Patrias') on conflict do nothing`;

    expect(columnas).toHaveLength(1);
    expect(await migrarBaseControl(control)).toEqual([]);
  });

  it("guarda y lee el perfil con la RLS activa", async () => {
    await repositorio.guardarPerfil(PERFIL);

    expect(await repositorio.obtenerPerfil()).toEqual(PERFIL);
  });

  it("agrega, ordena y quita fotos", async () => {
    const a = await repositorio.agregarFoto("a.webp");
    const b = await repositorio.agregarFoto("b.webp");

    await repositorio.ordenarFotos([b.id, a.id]);
    expect((await repositorio.listarFotos()).map((foto) => foto.clave)).toEqual(["b.webp", "a.webp"]);

    expect(await repositorio.quitarFoto(a.id)).toBe("a.webp");
    expect(await repositorio.quitarFoto(a.id)).toBeNull();
  });

  it("otra empresa no ve ni escribe nada en esta base (RNF-MT-02)", async () => {
    const intrusa = new ComplejoPostgres(conexiones.base(baseEmpresa), OTRA);

    expect(await intrusa.listarFotos()).toEqual([]);
    await expect(intrusa.obtenerPerfil()).rejects.toThrow();
    await expect(empresa`insert into foto_complejo (clave, orden) values ('x.webp', 1)`).rejects.toThrow();
  });

  it("la auditoría es de solo inserción", async () => {
    await repositorio.auditar({
      usuarioId: USUARIO,
      accion: "perfil.editar",
      despues: PERFIL,
    });

    await expect(
      empresa.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
        await tx`delete from auditoria`;
      }),
    ).rejects.toThrow("solo inserción");
  });

  it("las tablas nuevas tienen valores por defecto y límites", async () => {
    await expect(
      empresa.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
        await tx`insert into cancha (nombre, deporte, superficie, capacidad, plano_x) values ('Uno', 'futbol', 'grass', 10, 150)`;
      }),
    ).rejects.toThrow();

    const [politica] = await empresa.begin(async (tx) => {
      await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
      return tx<{ separacion_min: number; aviso_pago_min: number }[]>`insert into politica default values returning separacion_min, aviso_pago_min`;
    });

    expect(politica).toEqual({ separacion_min: 5, aviso_pago_min: 30 });
  });
});
