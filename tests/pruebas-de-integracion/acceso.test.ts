import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { abrirDependencias } from "../../apps/api/src/infrastructure/abrir-dependencias";
import { configuracionLocal } from "../../apps/api/src/infrastructure/config/entorno";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { migrarBaseControl } from "../../apps/api/src/infrastructure/base-de-datos/migrador";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const baseControl = `pfprueba_acceso_${Date.now().toString(36)}`;

describe("acceso con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let deps: ReturnType<typeof abrirDependencias>;
  let empresaId: string;

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");

    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);

    const cadena = cadenaParaBase(cadenaServidor, baseControl);
    control = abrirConexion(cadena);
    await migrarBaseControl(control);

    const [plan] = await control<{ id: string }[]>`select id from plan limit 1`;
    const [empresa] = await control<{ id: string }[]>`
      insert into empresa (nombre, ruc, subdominio, estado, plan_id, nombre_base)
      values ('Canchas', '20111111111', 'canchas', 'activa', ${plan?.id ?? ""}, 'pf_canchas') returning id
    `;
    empresaId = empresa?.id ?? "";

    deps = abrirDependencias(configuracionLocal(cadena));
  });

  afterAll(async () => {
    await deps?.cerrar();
    await control?.end({ timeout: 5 });
    await servidor?.unsafe(`drop database if exists "${baseControl}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("crea una cuenta pendiente, sin contraseña", async () => {
    const usuario = await deps.usuarios.crear({ correo: "ana@prueba.pe", nombre: "Ana", hashClave: null, dni: "12345678", correoConfirmado: false });

    expect(usuario).toMatchObject({ hashClave: null, dni: "12345678", esAdminGlobal: false, correoConfirmado: false });
  });

  it("guarda la membresía, la reemplaza y lista el personal", async () => {
    const usuario = await deps.usuarios.buscarPorCorreo("ana@prueba.pe");
    const usuarioId = usuario?.id ?? "";

    await deps.membresias.guardar({ usuarioId, empresaId, rol: "cajero", ficha: { celular: "987654321", sexo: "F", distrito: "Ayacucho" } });
    await deps.membresias.cambiarActiva(usuarioId, empresaId, false);
    await deps.membresias.guardar({ usuarioId, empresaId, rol: "garitero" });

    expect(await deps.membresias.buscar(usuarioId, empresaId)).toEqual({ rol: "garitero", activa: true });
    expect(await deps.membresias.listarPersonal(empresaId)).toMatchObject([{ correo: "ana@prueba.pe", rol: "garitero", cuentaActivada: false, ficha: { celular: "987654321", sexo: "F", distrito: "Ayacucho" } }]);
  });

  it("un enlace nuevo invalida el anterior y solo se usa una vez", async () => {
    const usuario = await deps.usuarios.buscarPorCorreo("ana@prueba.pe");
    const datos = { usuarioId: usuario?.id ?? "", tipo: "invitacion" as const, empresaId, venceEn: new Date(Date.now() + 60_000) };

    await deps.enlaces.crear({ ...datos, hashToken: "primero" });
    await deps.enlaces.crear({ ...datos, hashToken: "segundo" });

    expect(await deps.enlaces.buscar("primero")).toBeNull();
    expect(await deps.enlaces.marcarUsado("segundo", new Date())).toBe(true);
    expect(await deps.enlaces.marcarUsado("segundo", new Date())).toBe(false);
  });

  it("cambia la contraseña y confirma el correo", async () => {
    const usuario = await deps.usuarios.buscarPorCorreo("ana@prueba.pe");

    await deps.usuarios.cambiarClave(usuario?.id ?? "", "hash-nuevo");
    await deps.usuarios.confirmarCorreo(usuario?.id ?? "");

    expect(await deps.usuarios.buscarPorId(usuario?.id ?? "")).toMatchObject({ hashClave: "hash-nuevo", correoConfirmado: true });
  });

  it("cierra las sesiones de una dirección o todas", async () => {
    const usuario = await deps.usuarios.buscarPorCorreo("ana@prueba.pe");
    const usuarioId = usuario?.id ?? "";
    const venceEn = new Date(Date.now() + 60_000);

    await deps.sesiones.crear({ hashToken: "s-canchas", usuarioId, venceEn, ambito: "canchas" });
    await deps.sesiones.crear({ hashToken: "s-otra", usuarioId, venceEn, ambito: "otra" });

    expect(await deps.sesiones.buscarVigente("s-canchas", new Date())).toMatchObject({ ambito: "canchas" });

    await deps.sesiones.eliminarDeUsuario(usuarioId, "canchas");
    expect(await deps.sesiones.buscarVigente("s-canchas", new Date())).toBeNull();
    expect(await deps.sesiones.buscarVigente("s-otra", new Date())).not.toBeNull();

    await deps.sesiones.eliminarDeUsuario(usuarioId);
    expect(await deps.sesiones.buscarVigente("s-otra", new Date())).toBeNull();
  });

  it("la migración 2 marca como confirmados a los Admin Global existentes", async () => {
    const [columna] = await control<{ is_nullable: string }[]>`
      select is_nullable from information_schema.columns where table_name = 'usuario' and column_name = 'hash_clave'
    `;

    expect(columna?.is_nullable).toBe("YES");
    expect(await migrarBaseControl(control)).toEqual([]);
  });
});
