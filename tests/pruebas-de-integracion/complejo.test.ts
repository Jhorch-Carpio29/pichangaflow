import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { drizzle } from "drizzle-orm/postgres-js";
import { CalendarioPostgres, FeriadosPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-calendario";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { HorarioPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-horario";
import { PoliticasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-politicas";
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

  describe("canchas", () => {
    const DATOS = { nombre: "Cancha 1", deporte: "futbol" as const, superficie: "grass_sintetico" as const, techada: false, capacidad: 14 };
    const canchas = () => new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA);

    it("crea, edita, mueve y cambia de estado", async () => {
      const creada = await canchas().crear(DATOS, { x: 14, y: 18, giro: 0 });

      await canchas().editar(creada.id, { ...DATOS, techada: true });
      await canchas().guardarPlano([{ id: creada.id, x: 62.5, y: 40, giro: 90 }]);
      await canchas().cambiarEstado(creada.id, "mantenimiento");

      expect(await canchas().buscar(creada.id)).toMatchObject({ techada: true, estado: "mantenimiento", plano: { x: 62.5, y: 40, giro: 90 }, fotos: [] });
    });

    it("no repite nombres, sin importar mayúsculas", async () => {
      await expect(canchas().crear({ ...DATOS, nombre: "CANCHA 1" }, { x: 10, y: 10, giro: 0 })).rejects.toMatchObject({ codigo: "cancha_duplicada" });
    });

    it("las fotos pertenecen a su cancha", async () => {
      const [cancha] = await canchas().listar();
      const foto = await canchas().agregarFoto(cancha?.id ?? "", "f1.webp");

      expect(await canchas().quitarFoto(crypto.randomUUID(), foto.id)).toBeNull();
      expect((await canchas().listar())[0]?.fotos.map((f) => f.clave)).toEqual(["f1.webp"]);
      expect(await canchas().quitarFoto(cancha?.id ?? "", foto.id)).toBe("f1.webp");
    });

    it("otra empresa no ve las canchas", async () => {
      expect(await new CanchasPostgres(conexiones.base(baseEmpresa), OTRA).listar()).toEqual([]);
    });
  });

  describe("horario, tarifas y calendario", () => {
    const horario = () => new HorarioPostgres(conexiones.base(baseEmpresa), EMPRESA);
    const calendario = () => new CalendarioPostgres(conexiones.base(baseEmpresa), EMPRESA);

    it("el horario empieza por defecto y se guarda con su duración", async () => {
      const inicial = await horario().obtenerHorario();
      expect(inicial.duracionTurno).toBe(60);
      expect(inicial.dias).toHaveLength(7);

      const nuevo = { duracionTurno: 90 as const, dias: inicial.dias.map((dia) => (dia.dia === 5 ? { ...dia, apertura: "18:00", cierre: "01:00" } : dia)) };
      await horario().guardarHorario(nuevo);
      await horario().guardarHorario(nuevo);

      expect(await horario().obtenerHorario()).toEqual(nuevo);
    });

    it("guarda tarifas hasta las 24:00 y el precio de feriado, y las reemplaza", async () => {
      const [cancha] = await new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA).listar();
      const id = cancha?.id ?? "";
      const tarifas = [
        { dias: [1, 2, 3] as (1 | 2 | 3)[], desde: "08:00", hasta: "18:00", precio: 6000 },
        { dias: [1, 2, 3] as (1 | 2 | 3)[], desde: "18:00", hasta: "24:00", precio: 9000 },
      ];

      await horario().guardarTarifas(id, { tarifas, precioFeriado: 12000 });
      expect(await horario().tarifasDe(id)).toEqual({ tarifas, precioFeriado: 12000 });

      await horario().guardarTarifas(id, { tarifas: tarifas.slice(1), precioFeriado: null });
      expect((await horario().todasLasTarifas()).get(id)).toEqual({ tarifas: tarifas.slice(1), precioFeriado: null });
    });

    it("lee días especiales y bloqueos que tocan el rango", async () => {
      await empresa.begin(async (tx) => {
        await tx`select set_config('app.empresa_id', ${EMPRESA}, true)`;
        await tx`insert into dia_especial (empresa_id, fecha, tipo, motivo) values (${EMPRESA}, '2026-12-25', 'cierre_propio', 'Navidad')`;
        await tx`insert into bloqueo (rango, motivo, creado_por) values (tstzrange('2026-12-07 14:00-05', '2026-12-07 16:00-05'), 'Riego', ${USUARIO})`;
      });

      expect(await calendario().diasEspecialesEntre("2026-12-24", "2026-12-26")).toEqual([{ fecha: "2026-12-25", tipo: "cierre_propio", motivo: "Navidad" }]);

      const bloqueos = await calendario().bloqueosEntre(new Date("2026-12-07T15:00:00-05:00"), new Date("2026-12-07T15:30:00-05:00"));
      expect(bloqueos).toMatchObject([{ canchaId: null, motivo: "Riego" }]);
      expect(bloqueos[0]?.inicio.toISOString()).toBe("2026-12-07T19:00:00.000Z");
      expect(await calendario().bloqueosEntre(new Date("2026-12-07T16:00:00-05:00"), new Date("2026-12-07T17:00:00-05:00"))).toEqual([]);
    });

    it("lee los feriados nacionales de la base de control", async () => {
      const feriados = new FeriadosPostgres(drizzle(control));
      expect(await feriados.entre("2027-07-01", "2027-07-31")).toEqual([{ fecha: "2027-07-28", nombre: "Fiestas Patrias" }]);
    });
  });

  describe("cierres, bloqueos y feriados (escritura)", () => {
    const calendario = () => new CalendarioPostgres(conexiones.base(baseEmpresa), EMPRESA);

    it("cierra y abre un feriado sin duplicar la marca", async () => {
      await calendario().marcarFeriado("2027-07-28", false);
      await calendario().marcarFeriado("2027-07-28", false);
      expect(await calendario().diasEspecialesEntre("2027-07-28", "2027-07-28")).toEqual([{ fecha: "2027-07-28", tipo: "feriado_cerrado", motivo: null }]);

      await calendario().marcarFeriado("2027-07-28", true);
      expect(await calendario().diasEspecialesEntre("2027-07-28", "2027-07-28")).toEqual([]);
    });

    it("agrega un cierre propio una sola vez y lo quita", async () => {
      await calendario().agregarCierre("2027-01-02", "Inventario");
      await expect(calendario().agregarCierre("2027-01-02", "Otra vez")).rejects.toMatchObject({ codigo: "accion_no_permitida" });

      expect(await calendario().quitarCierre("2027-01-02")).toBe(true);
      expect(await calendario().quitarCierre("2027-01-02")).toBe(false);
    });

    it("crea un bloqueo con su rango y lo quita", async () => {
      const creado = await calendario().crearBloqueo({
        canchaId: null,
        inicio: new Date("2027-03-02T14:00:00-05:00"),
        fin: new Date("2027-03-02T16:00:00-05:00"),
        motivo: "Pintura",
        creadoPor: USUARIO,
      });

      expect(creado).toMatchObject({ canchaId: null, motivo: "Pintura" });
      expect(creado.inicio.toISOString()).toBe("2027-03-02T19:00:00.000Z");
      expect(await calendario().quitarBloqueo(creado.id)).toBe(true);
      expect(await calendario().quitarBloqueo(creado.id)).toBe(false);
    });

    it("guarda feriados nacionales sin duplicarlos", async () => {
      const feriados = new FeriadosPostgres(drizzle(control));
      const nuevos = [
        { fecha: "2028-07-28", nombre: "Fiestas Patrias" },
        { fecha: "2028-07-29", nombre: "Fiestas Patrias" },
      ];

      expect(await feriados.guardar(nuevos)).toBe(2);
      expect(await feriados.guardar(nuevos)).toBe(0);
      expect(await feriados.guardar([])).toBe(0);
    });
  });

  describe("políticas y medios de pago", () => {
    const politicas = () => new PoliticasPostgres(conexiones.base(baseEmpresa), EMPRESA);

    it("las políticas guardadas reemplazan a las anteriores", async () => {
      const nuevas = { separacionMin: 8, avisoPagoMin: 20, anticipacionMinHoras: 2, anticipacionMaxDias: 15, cancelacionHoras: 12, adelantoEventoPct: 40, plazoAdelantoDias: 5 };

      await politicas().guardar(nuevas);
      await politicas().guardar({ ...nuevas, separacionMin: 6 });

      expect(await politicas().obtener()).toEqual({ ...nuevas, separacionMin: 6 });
    });

    it("guarda el QR y los datos de Yape, y siempre lista los tres medios", async () => {
      await politicas().guardarQr("yape", "qr-yape.png");
      await politicas().guardarMedio("yape", { numero: "987654321", titular: "Canchas Prueba", activo: true });

      expect(await politicas().mediosDePago()).toEqual([
        { tipo: "yape", numero: "987654321", titular: "Canchas Prueba", qrClave: "qr-yape.png", activo: true },
        { tipo: "plin", numero: null, titular: null, qrClave: null, activo: false },
        { tipo: "culqi", numero: null, titular: null, qrClave: null, activo: false },
      ]);
    });
  });
});
