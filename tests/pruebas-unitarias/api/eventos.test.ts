import { esquemaDetalleEvento, esquemaEvento, type NuevoEvento, type SolicitudEvento } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import {
  ajustarTotal,
  detalleEvento,
  fijarTarifaCancha,
  fijarTarifaComplejo,
  listarEventos,
  registrarEvento,
  solicitarEvento,
  tarifasEventos,
  verChoques,
} from "../../../apps/api/src/application/casos-de-uso/eventos/solicitudes";
import { aprobarEvento, rechazarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/aprobacion";
import { crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { cancelarReserva } from "../../../apps/api/src/application/casos-de-uso/reservas/mis-reservas";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, en, preparar } from "./escenario-reservas";

/** Un complejo con la cancha "Uno" a S/ 400 por día, "Dos" sin tarifa por día y el complejo a S/ 1 000. */
async function conTarifas() {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const ana = base.como(base.ana);
  const dos = await crearCancha({ nombre: "Dos", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 }, base.admin, base.deps);
  await fijarTarifaCancha(base.cancha.id, 40_000, admin, base.deps);
  await fijarTarifaComplejo(100_000, admin, base.deps);
  const solicitud = (extra: Partial<SolicitudEvento> = {}): SolicitudEvento => ({
    tipo: "campeonato",
    primerDia: "2030-01-12",
    ultimoDia: "2030-01-13",
    canchas: [base.cancha.id],
    asistentes: 80,
    contacto: { nombre: "Ana Torres", celular: "987111222" },
    ...extra,
  });
  const registro = (extra: Partial<NuevoEvento> = {}): NuevoEvento => ({ ...solicitud(), cliente: { tipo: "cuenta", correo: base.ana.correo }, ...extra });
  return { ...base, adminCtx: admin, anaCtx: ana, dos, solicitud, registro };
}

describe("tarifas por día (FR-001)", () => {
  it("solo el admin las fija; la vista pública muestra cuáles se alquilan", async () => {
    const { deps, empresa, cancha, dos, anaCtx, como, cajero } = await conTarifas();

    expect(await tarifasEventos(empresa, deps)).toEqual({
      canchas: [
        { id: cancha.id, nombre: "Uno", tarifaDia: 40_000 },
        { id: dos.id, nombre: "Dos", tarifaDia: null },
      ],
      complejo: 100_000,
    });
    await expect(fijarTarifaCancha(dos.id, 30_000, anaCtx, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(fijarTarifaComplejo(null, como(cajero, "cajero"), deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("solicitar un evento (FR-002, FR-003)", () => {
  it("campeonato de 2 días en la cancha Uno: total S/ 800, solicitado y en vivo (prueba independiente de la US1)", async () => {
    const { deps, anaCtx, solicitud, sala, auditoria, reservasDe, empresa } = await conTarifas();
    sala.avisos.length = 0;

    const evento = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);

    expect(esquemaEvento.parse(evento)).toMatchObject({
      estado: "solicitado",
      dias: 2,
      totalCalculado: 80_000,
      total: 80_000,
      pagado: 0,
      saldo: 80_000,
      adelanto: null,
      cliente: { nombre: "ana", correo: "ana@ejemplo.pe" },
      canchas: [{ nombre: "Uno", tarifaDia: 40_000 }],
    });
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["eventos", "avisos"]);
    expect(auditoria.at(-1)?.accion).toBe("evento.solicitar");
    // Una solicitud no aparta días.
    expect(reservasDe(empresa).reservas).toHaveLength(0);
  });

  it("el complejo completo usa su tarifa por día", async () => {
    const { deps, anaCtx, solicitud } = await conTarifas();
    const evento = await solicitarEvento(solicitud({ tipo: "concierto", aforo: 300, canchas: "complejo" }), anaCtx, deps, AHORA);
    expect(evento).toMatchObject({ complejoCompleto: true, canchas: [], total: 200_000, aforo: 300 });
  });

  it("una cancha sin tarifa por día se pide con el total por definir; no se aprueba hasta fijarlo", async () => {
    const { deps, anaCtx, adminCtx, solicitud, dos } = await conTarifas();
    const evento = await solicitarEvento(solicitud({ canchas: [dos.id] }), anaCtx, deps, AHORA);
    expect(evento).toMatchObject({ estado: "solicitado", totalCalculado: 0, total: 0, canchas: [{ nombre: "Dos", tarifaDia: null }] });

    await expect(aprobarEvento(evento.id, adminCtx, (subdominio: string) => `https://${subdominio}.pichangaflow.online`, deps, AHORA)).rejects.toThrow("Fija el total");
    await ajustarTotal(evento.id, { total: 150_000, motivo: "Precio acordado con el cliente" }, adminCtx, deps);
    expect(await aprobarEvento(evento.id, adminCtx, (subdominio: string) => `https://${subdominio}.pichangaflow.online`, deps, AHORA)).toMatchObject({ estado: "aprobado", total: 150_000 });
  });

  it("no se pide hoy ni la cancha desconocida; el personal no solicita", async () => {
    const { deps, anaCtx, adminCtx, solicitud } = await conTarifas();
    await expect(solicitarEvento(solicitud({ primerDia: "2030-01-06" }), anaCtx, deps, AHORA)).rejects.toThrow("desde mañana");
    await expect(solicitarEvento(solicitud({ canchas: [crypto.randomUUID()] }), anaCtx, deps, AHORA)).rejects.toThrow("no existe");
    await expect(solicitarEvento(solicitud(), adminCtx, deps, AHORA)).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("registrar un evento desde el panel (FR-004, FR-005)", () => {
  it("nace aprobado, con adelanto y plazo de la política, y aparta sus días", async () => {
    const { deps, adminCtx, registro, reservasDe, empresa, cancha, sala } = await conTarifas();
    sala.avisos.length = 0;

    const evento = await registrarEvento(registro(), adminCtx, deps, AHORA);

    expect(evento).toMatchObject({ estado: "aprobado", adelanto: 40_000, venceEn: "2030-01-09T15:00:00.000Z", cliente: { correo: "ana@ejemplo.pe" } });
    const apartadas = reservasDe(empresa).reservas;
    expect(apartadas.map(({ canchaId, estado, monto }) => ({ canchaId, estado, monto }))).toEqual([{ canchaId: cancha.id, estado: "pagada", monto: 0 }]);
    expect(apartadas[0]?.inicio.toISOString()).toBe("2030-01-12T05:00:00.000Z");
    expect(sala.avisos.map(({ aviso }) => [aviso.tipo, aviso.fecha])).toEqual([
      ["eventos", undefined],
      ["disponibilidad", "2030-01-12"],
      ["disponibilidad", "2030-01-13"],
    ]);
  });

  it("con una reserva en esos días no se registra; el total distinto pide motivo", async () => {
    const { deps, adminCtx, anaCtx, registro, cancha } = await conTarifas();
    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-12"), turnos: 1 }, anaCtx, deps, AHORA);

    await expect(registrarEvento(registro(), adminCtx, deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado", message: expect.stringContaining("1 choque") });
    await expect(registrarEvento(registro({ primerDia: "2030-01-19", ultimoDia: "2030-01-19", total: 30_000 }), adminCtx, deps, AHORA)).rejects.toThrow("motivo");

    const conDescuento = await registrarEvento(registro({ primerDia: "2030-01-19", ultimoDia: "2030-01-19", total: 30_000, motivoAjuste: "Cliente frecuente" }), adminCtx, deps, AHORA);
    expect(conDescuento).toMatchObject({ totalCalculado: 40_000, total: 30_000, motivoAjuste: "Cliente frecuente", adelanto: 15_000 });
  });

  it("sin tarifa por día se registra con el total acordado; sin total no", async () => {
    const { deps, adminCtx, registro, dos } = await conTarifas();
    await expect(registrarEvento(registro({ canchas: [dos.id] }), adminCtx, deps, AHORA)).rejects.toThrow("Escribe el total acordado");
    expect(await registrarEvento(registro({ canchas: [dos.id], total: 90_000 }), adminCtx, deps, AHORA)).toMatchObject({ estado: "aprobado", totalCalculado: 90_000, total: 90_000, motivoAjuste: null, adelanto: 45_000 });
  });

  it("los choques se ven antes de enviar: el cliente no ve de quién es la reserva", async () => {
    const { deps, adminCtx, anaCtx, cancha } = await conTarifas();
    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-12"), turnos: 1 }, anaCtx, deps, AHORA);
    const consulta = { primerDia: "2030-01-12", ultimoDia: "2030-01-13", canchas: [cancha.id] };

    const delPersonal = await verChoques(consulta, adminCtx, deps);
    expect(delPersonal).toHaveLength(1);
    expect(delPersonal[0]).toMatchObject({ tipo: "reserva", canchaNombre: "Uno" });
    expect(delPersonal[0]?.id).not.toBe("");
    expect(await verChoques(consulta, anaCtx, deps)).toEqual([expect.objectContaining({ tipo: "reserva", id: "", detalle: "Reservada" })]);
    expect(await verChoques({ ...consulta, primerDia: "2030-01-19", ultimoDia: "2030-01-19" }, anaCtx, deps)).toEqual([]);
    expect(await verChoques({ ...consulta, canchas: "complejo" }, anaCtx, deps)).toHaveLength(1);
  });

  it("para un cliente de mostrador; un correo sin cuenta no sirve", async () => {
    const { deps, adminCtx, registro, mostradorDe, empresa } = await conTarifas();
    const luis = await mostradorDe(empresa).repositorio.crearCliente({ dni: "45678912", nombre: "Luis Quispe", celular: "987333444", correo: null });

    expect(await registrarEvento(registro({ cliente: { tipo: "mostrador", id: luis.id } }), adminCtx, deps, AHORA)).toMatchObject({ cliente: { nombre: "Luis Quispe", correo: null } });
    await expect(registrarEvento(registro({ primerDia: "2030-01-19", ultimoDia: "2030-01-19", cliente: { tipo: "cuenta", correo: "nadie@ejemplo.pe" } }), adminCtx, deps, AHORA)).rejects.toMatchObject({
      codigo: "persona_no_encontrada",
    });
  });

  it("el detalle de una solicitud muestra los eventos que chocan, sin contarse a sí misma", async () => {
    const { deps, adminCtx, anaCtx, registro, solicitud } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    expect((await detalleEvento(pedido.id, adminCtx, deps)).choques).toEqual([]);

    await registrarEvento(registro({ primerDia: "2030-01-13", ultimoDia: "2030-01-13" }), adminCtx, deps, AHORA);
    const detalle = esquemaDetalleEvento.parse(await detalleEvento(pedido.id, adminCtx, deps));
    expect(detalle.choques.map(({ tipo, canchaNombre }) => [tipo, canchaNombre])).toEqual([["evento", "Uno"]]);
  });
});

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;

describe("aprobar y rechazar (FR-006 a FR-009)", () => {
  it("con una reserva activa en esos días no se aprueba; al cancelarla se aprueba, aparta los días y avisa al cliente (prueba independiente de la US2)", async () => {
    const { deps, adminCtx, anaCtx, solicitud, cancha, correos, sala, auditoria, empresa } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-12"), turnos: 1 }, anaCtx, deps, AHORA);

    expect((await detalleEvento(pedido.id, adminCtx, deps)).choques.map(({ tipo }) => tipo)).toEqual(["reserva"]);
    await expect(aprobarEvento(pedido.id, adminCtx, direccionDe, deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado", message: expect.stringContaining("1 choque") });

    await cancelarReserva(reserva.id, anaCtx, direccionDe, deps, AHORA);
    sala.avisos.length = 0;
    const aprobado = await aprobarEvento(pedido.id, adminCtx, direccionDe, deps, AHORA);

    expect(aprobado).toMatchObject({ estado: "aprobado", adelanto: 40_000, venceEn: "2030-01-09T15:00:00.000Z" });
    expect(auditoria.at(-1)?.accion).toBe("evento.aprobar");
    expect(sala.avisos.map(({ aviso }) => [aviso.tipo, aviso.fecha ?? aviso.eventoId])).toEqual([
      ["eventos", pedido.id],
      ["disponibilidad", "2030-01-12"],
      ["disponibilidad", "2030-01-13"],
      ["avisos", undefined],
    ]);
    expect(correos.at(-1)).toMatchObject({ para: "ana@ejemplo.pe", asunto: expect.stringContaining("aprobado"), texto: expect.stringContaining("S/ 400.00"), enlace: "https://canchas.pichangaflow.online/cuenta/eventos" });

    // Los días del evento salen morados y nadie los separa.
    const dia = await consultarDisponibilidad("2030-01-12", empresa, deps, AHORA);
    expect(new Set(dia.turnos.filter((turno) => turno.canchaId === cancha.id).map(({ estado }) => estado))).toEqual(new Set(["evento"]));
    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-12"), turnos: 1 }, anaCtx, deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
  });

  it("los días cerrados y los bloqueos también impiden aprobar", async () => {
    const { deps, adminCtx, anaCtx, solicitud, calendario } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    calendario.especiales.push({ fecha: "2030-01-13", tipo: "cierre_propio", motivo: "Fumigación" });
    calendario.bloqueos.push({ id: crypto.randomUUID(), canchaId: null, inicio: new Date("2030-01-12T13:00:00.000Z"), fin: new Date("2030-01-12T15:00:00.000Z"), motivo: "Mantenimiento" });

    expect((await detalleEvento(pedido.id, adminCtx, deps)).choques.map(({ tipo, detalle }) => [tipo, detalle])).toEqual([
      ["cierre", "Fumigación"],
      ["bloqueo", "Mantenimiento"],
    ]);
    await expect(aprobarEvento(pedido.id, adminCtx, direccionDe, deps, AHORA)).rejects.toThrow("2 choques");
  });

  it("dos solicitudes del mismo día: la segunda ve el choque con la aprobada", async () => {
    const { deps, adminCtx, anaCtx, solicitud } = await conTarifas();
    const uno = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    const dos = await solicitarEvento(solicitud({ primerDia: "2030-01-13" }), anaCtx, deps, AHORA);

    await aprobarEvento(uno.id, adminCtx, direccionDe, deps, AHORA);
    await expect(aprobarEvento(dos.id, adminCtx, direccionDe, deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
    expect((await detalleEvento(dos.id, adminCtx, deps)).choques.map(({ tipo, id }) => [tipo, id])).toEqual([["evento", uno.id]]);
  });

  it("rechazar pide motivo, avisa al cliente y no se decide dos veces; solo el admin decide", async () => {
    const { deps, adminCtx, anaCtx, solicitud, correos, auditoria, como, cajero } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);

    await expect(aprobarEvento(pedido.id, como(cajero, "cajero"), direccionDe, deps, AHORA)).rejects.toMatchObject({ codigo: "sin_permiso" });
    const rechazado = await rechazarEvento(pedido.id, { motivo: "Ese fin de semana hay torneo" }, adminCtx, direccionDe, deps);

    expect(rechazado).toMatchObject({ estado: "rechazado", motivo: "Ese fin de semana hay torneo" });
    expect(auditoria.at(-1)?.accion).toBe("evento.rechazar");
    expect(correos.at(-1)).toMatchObject({ para: "ana@ejemplo.pe", texto: expect.stringContaining("Ese fin de semana hay torneo") });
    await expect(aprobarEvento(pedido.id, adminCtx, direccionDe, deps, AHORA)).rejects.toMatchObject({ codigo: "transicion_invalida" });
    await expect(rechazarEvento(crypto.randomUUID(), { motivo: "Nada" }, adminCtx, direccionDe, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("no se aprueba un evento cuyos días ya pasaron", async () => {
    const { deps, adminCtx, anaCtx, solicitud } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    await expect(aprobarEvento(pedido.id, adminCtx, direccionDe, deps, new Date("2030-01-14T15:00:00.000Z"))).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });
});

describe("listar y ajustar (FR-003, FR-014)", () => {
  it("filtra por estado y mes; el total se ajusta con motivo", async () => {
    const { deps, adminCtx, anaCtx, solicitud, registro } = await conTarifas();
    const pedido = await solicitarEvento(solicitud(), anaCtx, deps, AHORA);
    await registrarEvento(registro({ primerDia: "2030-02-02", ultimoDia: "2030-02-02" }), adminCtx, deps, AHORA);

    expect((await listarEventos({ estado: "solicitado" }, adminCtx, deps)).map(({ id }) => id)).toEqual([pedido.id]);
    expect((await listarEventos({ mes: "2030-02" }, adminCtx, deps)).map(({ primerDia }) => primerDia)).toEqual(["2030-02-02"]);

    expect(await ajustarTotal(pedido.id, { total: 70_000, motivo: "Cliente frecuente" }, adminCtx, deps)).toMatchObject({ total: 70_000, saldo: 70_000, motivoAjuste: "Cliente frecuente" });
    await expect(ajustarTotal(pedido.id, { total: 70_000, motivo: "Otro" }, anaCtx, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(ajustarTotal(crypto.randomUUID(), { total: 1, motivo: "Nada" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas de eventos", () => {
  it("la tarifa pública no pide cuenta; solicitar sí; el cajero ve la lista pero no registra", async () => {
    const base = await conTarifas();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const pedir = (ruta: string, cookie = "", method = "GET", body?: unknown) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ingresar = async (correo: string) =>
      (await app.request("/api/acceso/ingresar", { method: "POST", headers: { host: "canchas.localhost", "content-type": "application/json" }, body: JSON.stringify({ correo, clave: "clave" }) })).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";

    const publica = await pedir("/api/publico/eventos/tarifas");
    expect(publica.status).toBe(200);
    expect((await publica.json()).complejo).toBe(100_000);
    expect((await pedir("/api/eventos/solicitudes", "", "POST", base.solicitud())).status).toBe(401);

    const cajero = await ingresar(base.cajero.correo);
    expect((await pedir("/api/eventos", cajero)).status).toBe(200);
    expect((await pedir("/api/eventos", cajero, "POST", base.registro())).status).toBe(403);
    expect((await pedir("/api/eventos/tarifa-complejo", cajero, "PUT", { tarifaDia: 1 })).status).toBe(403);
    expect((await pedir("/api/eventos?mes=2030-13", cajero)).status).toBe(422);
    const id = crypto.randomUUID();
    expect((await pedir(`/api/eventos/${id}/aprobar`, cajero, "POST")).status).toBe(403);
    expect((await pedir(`/api/eventos/${id}/rechazar`, cajero, "POST", { motivo: "" })).status).toBe(422);
  });
});
