import { describe, expect, it } from "vitest";
import { usarEnlace } from "../../../apps/api/src/application/casos-de-uso/acceso/enlaces";
import {
  cambiarClave,
  eliminarCuenta,
  guardarPerfil,
  marcarFavorito,
  misComplejos,
  misDatos,
  pedirCambioCorreo,
  verHistorial,
  verPerfil,
} from "../../../apps/api/src/application/casos-de-uso/cuenta/cuenta";
import { cancelarReserva } from "../../../apps/api/src/application/casos-de-uso/reservas/mis-reservas";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { AHORA, en, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;
const HORA = 60 * 60 * 1000;

async function conCuenta() {
  const base = await preparar();
  const cuentaDe = (usuario: typeof base.ana) => ({ usuario, empresa: base.empresa });
  return { ...base, deAna: cuentaDe(base.ana), cuentaDe };
}

describe("mi perfil (US2)", () => {
  it("guarda nombre, DNI y celular; la próxima reserva web lleva el celular (prueba independiente de la US2)", async () => {
    const { deps, deAna, como, ana, cancha, reservasDe, empresa } = await conCuenta();
    expect(await verPerfil(deAna, deps)).toEqual({ nombre: ana.nombre, correo: "ana@ejemplo.pe", dni: null, celular: null, correoPendiente: null });

    const perfil = await guardarPerfil({ nombre: "Ana Quispe", dni: "45678912", celular: "987654321" }, deAna, deps);
    expect(perfil).toMatchObject({ nombre: "Ana Quispe", dni: "45678912", celular: "987654321" });

    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    expect(reservasDe(empresa).reservas.at(-1)?.cliente).toMatchObject({ nombre: "Ana Quispe", celular: "987654321" });
  });

  it("el correo solo cambia al abrir el enlace del correo nuevo, y cierra las sesiones", async () => {
    const { deps, deAna, correos, ultimoToken, ana, sesiones } = await conCuenta();
    await expect(pedirCambioCorreo({ correo: "beto@ejemplo.pe" }, deAna, direccionDe, deps)).rejects.toMatchObject({ codigo: "correo_en_uso" });

    await pedirCambioCorreo({ correo: "ana.nueva@ejemplo.pe" }, deAna, direccionDe, deps);
    expect(correos.at(-1)).toMatchObject({ para: "ana.nueva@ejemplo.pe", asunto: "Confirma tu correo nuevo" });
    expect(await verPerfil(deAna, deps)).toMatchObject({ correo: "ana@ejemplo.pe", correoPendiente: "ana.nueva@ejemplo.pe" });

    sesiones.set("hash-sesion-1", { usuarioId: ana.id, venceEn: new Date(AHORA.getTime() + HORA), ambito: "canchas" });
    await usarEnlace({ token: ultimoToken() }, deps);
    expect(await verPerfil(deAna, deps)).toMatchObject({ correo: "ana.nueva@ejemplo.pe", correoPendiente: null });
    expect([...sesiones.values()].some(({ usuarioId }) => usuarioId === ana.id)).toBe(false);
  });

  it("cambiar la contraseña pide la actual y deja abierta solo esta sesión", async () => {
    const { deps, deAna, ana, sesiones } = await conCuenta();
    sesiones.set("esta", { usuarioId: ana.id, venceEn: new Date(AHORA.getTime() + HORA), ambito: "canchas" });
    sesiones.set("otra", { usuarioId: ana.id, venceEn: new Date(AHORA.getTime() + HORA), ambito: "canchas" });

    await expect(cambiarClave({ actual: "mala", nueva: "ClaveNueva123" }, { ...deAna, hashSesion: "esta" }, deps)).rejects.toMatchObject({ codigo: "clave_incorrecta" });
    await cambiarClave({ actual: "clave", nueva: "ClaveNueva123" }, { ...deAna, hashSesion: "esta" }, deps);

    expect(ana.hashClave).toBe("hash:ClaveNueva123");
    expect([...sesiones.keys()]).toEqual(["esta"]);
  });
});

describe("historial y favoritos (US3, US6)", () => {
  it("mezcla las reservas de dos complejos, de la más nueva a la más vieja, de 20 en 20 (prueba independiente de la US3)", async () => {
    const { deps, deAna, ana, como, cancha, empresa, empresaActiva, reservasDe, cuenta } = await conCuenta();
    const otra = await empresaActiva("pichanga-norte");
    const base = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    const guardada = reservasDe(empresa).reservas.find(({ id }) => id === base.id);
    for (let i = 1; i <= 24; i++) {
      const destino = i % 2 === 0 ? empresa : otra;
      reservasDe(destino).reservas.push({ ...structuredClone(guardada as NonNullable<typeof guardada>), id: crypto.randomUUID(), inicio: new Date(AHORA.getTime() - i * 24 * HORA), estado: "pagada" });
    }
    await cuenta.repositorio.registrarComplejo(ana.id, otra.id, AHORA);

    const primera = await verHistorial({}, deAna, deps);
    expect(primera.filas).toHaveLength(20);
    expect(primera.faltan).toEqual([]);
    expect(new Set(primera.filas.map(({ empresa: { id } }) => id))).toEqual(new Set([empresa.id, otra.id]));
    const inicios = primera.filas.map(({ inicio }) => inicio);
    expect(inicios).toEqual([...inicios].sort().reverse());

    const segunda = await verHistorial({ antesDe: primera.siguiente ?? undefined }, deAna, deps);
    expect(segunda.filas).toHaveLength(5);
    expect(segunda.siguiente).toBeNull();

    const soloOtra = await verHistorial({ empresaId: otra.id }, deAna, deps);
    expect(soloOtra.filas).toHaveLength(12);
  });

  it("si un complejo no responde, muestra el resto y dice cuál falta", async () => {
    const { deps, deAna, ana, como, cancha, empresaActiva, clienteEn, cuenta } = await conCuenta();
    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    const otra = await empresaActiva("pichanga-norte");
    await cuenta.repositorio.registrarComplejo(ana.id, otra.id, AHORA);
    clienteEn(otra).estado.falla = true;

    const historial = await verHistorial({}, deAna, deps);
    expect(historial.filas).toHaveLength(1);
    expect(historial.faltan).toEqual([otra.nombre]);
  });

  it("los favoritos salen primero", async () => {
    const { deps, deAna, ana, empresa, empresaActiva, cuenta } = await conCuenta();
    const otra = await empresaActiva("zeta-sport");
    await cuenta.repositorio.registrarComplejo(ana.id, empresa.id, AHORA);
    await marcarFavorito(otra.id, true, deAna, deps);

    expect((await misComplejos(deAna, direccionDe, deps)).map(({ id, favorito }) => [id, favorito])).toEqual([
      [otra.id, true],
      [empresa.id, false],
    ]);
    await expect(marcarFavorito(crypto.randomUUID(), true, deAna, deps)).rejects.toMatchObject({ codigo: "empresa_no_encontrada" });
  });
});

describe("privacidad (US5)", () => {
  it("descarga sus datos y, sin pendientes, elimina la cuenta dejando las reservas anónimas (prueba independiente de la US5)", async () => {
    const { deps, deAna, ana, como, cancha, empresa, reservasDe } = await conCuenta();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);

    const datos = await misDatos(deAna, deps, AHORA);
    expect(datos.perfil.correo).toBe("ana@ejemplo.pe");
    expect(datos.complejos[0]).toMatchObject({ subdominio: empresa.subdominio, reservas: [{ id: reserva.id }] });

    await expect(eliminarCuenta({ clave: "mala" }, deAna, deps, AHORA)).rejects.toMatchObject({ codigo: "clave_incorrecta" });
    await expect(eliminarCuenta({ clave: "clave" }, deAna, deps, AHORA)).rejects.toMatchObject({ codigo: "tiene_pendientes", pendientes: [{ complejo: empresa.nombre }] });

    await cancelarReserva(reserva.id, como(ana), direccionDe, deps, AHORA);
    await eliminarCuenta({ clave: "clave" }, deAna, deps, AHORA);

    expect(ana).toMatchObject({ nombre: "Cliente eliminado", correo: `eliminado-${ana.id}@pichangaflow.invalid`, hashClave: null, dni: null });
    expect(reservasDe(empresa).reservas.find(({ id }) => id === reserva.id)?.cliente).toMatchObject({ nombre: "Cliente eliminado", correo: null });
    await expect(verPerfil(deAna, deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });

  it("el personal de un complejo no puede eliminar su cuenta desde aquí", async () => {
    const { deps, cajero, cuentaDe } = await conCuenta();
    await expect(eliminarCuenta({ clave: "clave" }, cuentaDe(cajero), deps, AHORA)).rejects.toMatchObject({ codigo: "es_personal" });
  });
});
