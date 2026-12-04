import type { DatosCancha } from "@pichangaflow/shared";
import { crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { guardarTarifas } from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { cambiarQrMedioPago, guardarMedioPago } from "../../../apps/api/src/application/casos-de-uso/complejo/politicas";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

// 2030-01-07 es lunes; "ahora" es el domingo anterior a las 10:00 de Lima.
export const AHORA = new Date("2030-01-06T10:00:00-05:00");
export const en = (hora: string, fecha = "2030-01-07") => `${fecha}T${hora}:00-05:00`;
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
export const PDF = new TextEncoder().encode("%PDF-1.7");
const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };

/** Escenario común de reservas: un complejo con una cancha con tarifas, Yape activo, clientes y un cajero. */
export async function preparar({ conYape = true } = {}) {
  const ana = usuarioDePrueba("ana@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: true });
  const beto = usuarioDePrueba("beto@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: true });
  const nuevo = usuarioDePrueba("nuevo@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: false });
  const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" });
  const dobles = crearDobles({ usuarios: [ADMIN, ana, beto, nuevo, cajero] });
  dobles.reloj.ahora = AHORA;
  const empresa = await dobles.empresaActiva("canchas");
  await dobles.deps.membresias.guardar({ usuarioId: cajero.id, empresaId: empresa.id, rol: "cajero" });
  const admin = { empresa, usuario: ADMIN };
  const cancha = await crearCancha(CANCHA, admin, dobles.deps);
  await guardarTarifas(
    cancha.id,
    {
      tarifas: [
        { dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 },
        { dias: [1, 2, 3, 4, 5, 6, 7], desde: "18:00", hasta: "24:00", precio: 9000 },
      ],
      precioFeriado: null,
    },
    admin,
    dobles.deps,
  );
  if (conYape) {
    await cambiarQrMedioPago("yape", PNG, admin, dobles.deps);
    await guardarMedioPago("yape", { numero: "987654321", titular: "Canchas Lima SAC", activo: true }, admin, dobles.deps);
  }

  const como = (usuario: typeof ana, rol = "cliente") => ({ empresa, usuario, rol });
  return { ...dobles, empresa, admin, cancha, ana, beto, nuevo, cajero, como };
}

