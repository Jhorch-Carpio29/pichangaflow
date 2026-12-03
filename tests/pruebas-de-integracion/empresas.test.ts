import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearEmpresa, reintentarAlta } from "../../apps/api/src/application/casos-de-uso/empresas/alta-empresa";
import { iniciarSesion } from "../../apps/api/src/application/casos-de-uso/acceso/iniciar-sesion";
import { abrirDependencias } from "../../apps/api/src/infrastructure/abrir-dependencias";
import { configuracionLocal } from "../../apps/api/src/infrastructure/config/entorno";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import { HashPbkdf2 } from "../../apps/api/src/infrastructure/seguridad/hash-pbkdf2";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pf_prueba_control_${sufijo}`;

describe("empresas con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let cadena: string;
  let control: ConexionSql;
  let deps: ReturnType<typeof abrirDependencias>;
  let planId: string;
  let usuarioId: string;
  const bases: string[] = [];

  const actor = () => ({ usuarioId, ip: "local" });

  const datos = (nombre: string, ruc: string) => ({ nombre, ruc, subdominio: `${nombre}-${sufijo}`, planId });

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");

    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);

    cadena = cadenaParaBase(cadenaServidor, baseControl);
    control = abrirConexion(cadena);
    await migrarBaseControl(control);

    const [plan] = await control<{ id: string }[]>`select id from plan limit 1`;
    planId = plan?.id ?? "";

    const hashClave = await new HashPbkdf2().generar("clave-de-prueba");
    const [usuario] = await control<{ id: string }[]>`
      insert into usuario (correo, hash_clave, nombre, es_admin_global)
      values ('admin@prueba.pe', ${hashClave}, 'Admin', true) returning id
    `;
    usuarioId = usuario?.id ?? "";

    deps = abrirDependencias(configuracionLocal(cadena));
  });

  afterAll(async () => {
    await deps?.cerrar();
    await control?.end({ timeout: 5 });
    for (const base of [...bases, baseControl]) {
      await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    }
    await servidor?.end({ timeout: 5 });
  });

  it("repetir las migraciones de control no cambia nada", async () => {
    expect(await migrarBaseControl(control)).toEqual([]);
  });

  it("ingresa con la contraseña real y crea una sesión", async () => {
    const { token } = await iniciarSesion({ correo: "admin@prueba.pe", clave: "clave-de-prueba", ip: "local", subdominio: "admin" }, deps);
    const sesion = await deps.sesiones.buscarVigente(await deps.tokens.huella(token), new Date());

    expect(sesion).toMatchObject({ ambito: "admin", usuario: { correo: "admin@prueba.pe" } });
  });

  it("cuenta y limpia los intentos fallidos", async () => {
    await deps.intentos.registrar({ correo: "x@prueba.pe", ip: "9.9.9.9" });

    expect(await deps.intentos.contar({ correo: "x@prueba.pe", ip: "0.0.0.0", desde: new Date(0) })).toBe(1);

    await deps.intentos.limpiar("x@prueba.pe");

    expect(await deps.intentos.contar({ correo: "x@prueba.pe", ip: "0.0.0.0", desde: new Date(0) })).toBe(0);
  });

  it("crea cada empresa con su base y las mantiene aisladas (RNF-MT-02)", async () => {
    const primera = await crearEmpresa(datos("alfa", "20111111111"), actor(), deps);
    const segunda = await crearEmpresa(datos("beta", "20222222222"), actor(), deps);
    bases.push(primera.nombreBase, segunda.nombreBase);

    expect(primera.estado).toBe("activa");
    expect(segunda.estado).toBe("activa");
    expect(primera.nombreBase).not.toBe(segunda.nombreBase);

    const sqlPrimera = abrirConexion(cadenaParaBase(cadena, primera.nombreBase));

    try {
      const filas = await sqlPrimera.begin(async (transaccion) => {
        await transaccion`select set_config('app.empresa_id', ${primera.id}, true)`;
        return transaccion<{ nombre: string; empresa_id: string }[]>`select nombre, empresa_id from complejo`;
      });

      expect(filas).toHaveLength(1);
      expect(filas[0]?.empresa_id).toBe(primera.id);
      expect(JSON.stringify(filas)).not.toContain(segunda.id);
    } finally {
      await sqlPrimera.end({ timeout: 5 });
    }
  });

  it("RLS impide leer filas de otra empresa dentro de una base", async () => {
    const [empresa] = await deps.empresas.listar("alfa");
    const sqlEmpresa = abrirConexion(cadenaParaBase(cadena, empresa?.nombreBase ?? ""));
    const rol = `rol_prueba_${sufijo}`;

    try {
      await sqlEmpresa.unsafe(`create role ${rol}; grant select on complejo to ${rol}`);

      const contar = (empresaId: string) =>
        sqlEmpresa.begin(async (transaccion) => {
          await transaccion.unsafe(`set local role ${rol}`);
          await transaccion`select set_config('app.empresa_id', ${empresaId}, true)`;
          return (await transaccion`select id from complejo`).length;
        });

      expect(await contar(empresa?.id ?? "")).toBe(1);
      expect(await contar("00000000-0000-4000-8000-000000000000")).toBe(0);
    } finally {
      await sqlEmpresa.unsafe(`revoke all on complejo from ${rol}; drop role ${rol}`);
      await sqlEmpresa.end({ timeout: 5 });
    }
  });

  it("rechaza duplicados con un error claro", async () => {
    await expect(crearEmpresa(datos("alfa", "20333333333"), actor(), deps)).rejects.toMatchObject({ codigo: "subdominio_duplicado" });
    await expect(crearEmpresa(datos("gamma", "20111111111"), actor(), deps)).rejects.toMatchObject({ codigo: "ruc_duplicado" });
  });

  it("busca sin distinguir mayúsculas y trata % como texto", async () => {
    expect(await deps.empresas.listar("ALFA")).toHaveLength(1);
    expect(await deps.empresas.listar("%")).toHaveLength(0);
  });

  it("reintentar un alta no duplica la base ni el complejo", async () => {
    const [empresa] = await deps.empresas.listar("beta");
    await deps.empresas.cambiarEstado(empresa?.id ?? "", "con_error");

    const recuperada = await reintentarAlta(empresa?.id ?? "", actor(), deps);

    expect(recuperada.estado).toBe("activa");

    const sqlEmpresa = abrirConexion(cadenaParaBase(cadena, recuperada.nombreBase));

    try {
      expect(await migrarBaseEmpresa(sqlEmpresa, control, recuperada.id)).toEqual([]);
      const filas = await sqlEmpresa.begin(async (transaccion) => {
        await transaccion`select set_config('app.empresa_id', ${recuperada.id}, true)`;
        return transaccion`select id from complejo`;
      });
      expect(filas).toHaveLength(1);
    } finally {
      await sqlEmpresa.end({ timeout: 5 });
    }
  });

  it("registra la versión de cada base", async () => {
    const filas = await control`select empresa_id from version_migracion`;

    expect(filas.length).toBeGreaterThanOrEqual(2);
  });

  it("no permite alterar la auditoría", async () => {
    await expect(control`delete from auditoria_global`).rejects.toThrow("solo inserción");
  });
});
