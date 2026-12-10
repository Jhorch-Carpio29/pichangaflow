import { describe, expect, it } from "vitest";
import { crearEmpresa, reintentarAlta } from "../../../apps/api/src/application/casos-de-uso/empresas/alta-empresa";
import { obtenerEmpresa, obtenerEmpresaActual } from "../../../apps/api/src/application/casos-de-uso/empresas/consultar-empresas";
import { editarEmpresa, reactivarEmpresa, suspenderEmpresa } from "../../../apps/api/src/application/casos-de-uso/empresas/gestionar-empresa";
import { nombreDeBase, validarTransicion } from "../../../apps/api/src/domain/empresa/empresa";
import { ACTOR, crearDobles, DATOS_EMPRESA } from "./dobles";

describe("reglas de la empresa", () => {
  it("arma el nombre de su base", () => {
    expect(nombreDeBase("canchas-lima")).toBe("pf_canchas_lima");
  });

  it("no permite saltar estados", () => {
    expect(() => validarTransicion("preparando", "suspendida")).toThrow();
    expect(() => validarTransicion("suspendida", "con_error")).toThrow();
    expect(() => validarTransicion("activa", "suspendida")).not.toThrow();
  });
});

describe("alta de empresa", () => {
  it("queda activa con su base preparada y deja auditoría", async () => {
    const { deps, estado, auditoria } = crearDobles();

    const empresa = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    expect(empresa.estado).toBe("activa");
    expect(estado.basesPreparadas).toEqual(["pf_canchas_lima"]);
    expect(auditoria.map(({ accion }) => accion)).toEqual(["empresa.alta"]);
  });

  it("rechaza un plan inexistente", async () => {
    const { deps } = crearDobles();
    const datos = { ...DATOS_EMPRESA, planId: "00000000-0000-4000-8000-000000000000" };

    await expect(crearEmpresa(datos, ACTOR, deps)).rejects.toMatchObject({ codigo: "plan_no_encontrado" });
  });

  it("rechaza subdominio y RUC repetidos", async () => {
    const { deps } = crearDobles();
    await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    await expect(crearEmpresa({ ...DATOS_EMPRESA, ruc: "20999999999" }, ACTOR, deps)).rejects.toMatchObject({ codigo: "subdominio_duplicado" });
    await expect(crearEmpresa({ ...DATOS_EMPRESA, subdominio: "otra" }, ACTOR, deps)).rejects.toMatchObject({ codigo: "ruc_duplicado" });
  });

  it("queda con error si falla la base, y el reintento la activa", async () => {
    const { deps, estado } = crearDobles({ falloBase: true });

    const fallida = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);
    expect(fallida.estado).toBe("con_error");

    estado.falloBase = false;
    const recuperada = await reintentarAlta(fallida.id, ACTOR, deps);

    expect(recuperada.estado).toBe("activa");
  });

  it("solo reintenta altas con error", async () => {
    const { deps } = crearDobles();
    const empresa = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    await expect(reintentarAlta(empresa.id, ACTOR, deps)).rejects.toMatchObject({ codigo: "transicion_invalida" });
  });
});

describe("gestión de empresas", () => {
  it("edita y deja auditoría", async () => {
    const { deps, auditoria } = crearDobles();
    const { id } = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    const editada = await editarEmpresa(id, { nombre: "Nuevo nombre" }, ACTOR, deps);

    expect(editada.nombre).toBe("Nuevo nombre");
    expect(auditoria.at(-1)?.accion).toBe("empresa.edicion");
  });

  it("rechaza editar con un plan inexistente", async () => {
    const { deps } = crearDobles();
    const { id } = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    await expect(editarEmpresa(id, { planId: "00000000-0000-4000-8000-000000000000" }, ACTOR, deps)).rejects.toMatchObject({
      codigo: "plan_no_encontrado",
    });
  });

  it("suspende y reactiva", async () => {
    const { deps } = crearDobles();
    const { id } = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    expect((await suspenderEmpresa(id, ACTOR, deps)).estado).toBe("suspendida");
    await expect(suspenderEmpresa(id, ACTOR, deps)).rejects.toMatchObject({ codigo: "transicion_invalida" });
    expect((await reactivarEmpresa(id, ACTOR, deps)).estado).toBe("activa");
  });

  it("avisa si la empresa no existe", async () => {
    const { deps } = crearDobles();

    await expect(obtenerEmpresa("no-existe", deps)).rejects.toMatchObject({ codigo: "empresa_no_encontrada" });
  });
});

describe("empresa por subdominio", () => {
  it("devuelve la empresa activa correcta", async () => {
    const { deps } = crearDobles();
    await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);
    await crearEmpresa({ ...DATOS_EMPRESA, subdominio: "otra", ruc: "20999999999", nombre: "Otra" }, ACTOR, deps);

    await expect(obtenerEmpresaActual("otra", deps)).resolves.toMatchObject({ nombre: "Otra" });
  });

  it("avisa si está suspendida", async () => {
    const { deps } = crearDobles();
    const { id, subdominio } = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);
    await suspenderEmpresa(id, ACTOR, deps);

    await expect(obtenerEmpresaActual(subdominio, deps)).rejects.toMatchObject({ codigo: "empresa_suspendida" });
  });

  it.each([null, "no-existe"])("no encuentra %s", async (subdominio) => {
    const { deps } = crearDobles();

    await expect(obtenerEmpresaActual(subdominio, deps)).rejects.toMatchObject({ codigo: "empresa_no_encontrada" });
  });

  it("oculta una empresa con el alta incompleta", async () => {
    const { deps } = crearDobles({ falloBase: true });
    const { subdominio } = await crearEmpresa(DATOS_EMPRESA, ACTOR, deps);

    await expect(obtenerEmpresaActual(subdominio, deps)).rejects.toMatchObject({ codigo: "empresa_no_encontrada" });
  });
});
