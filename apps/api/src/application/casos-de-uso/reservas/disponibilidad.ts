import { esquemaDisponibilidad, type Disponibilidad } from "@pichangaflow/shared";
import { rangoSeparable } from "../../../domain/reservas/reglas";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Dependencias } from "../../dependencias";
import { consultarTurnos } from "../complejo/horario";

type Deps = Pick<
  Dependencias,
  "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe" | "politicasDe" | "cacheDisponibilidad" | "leerJunto"
>;

/**
 * La disponibilidad de un día tal como la ve cualquiera (RF-RES-02, RF-RES-03, RF-RES-12): turnos con
 * precio y estado, si se vende en línea y desde y hasta cuándo se puede separar. Se guarda 2 segundos
 * en caché; cada cambio de reserva la borra. Las canchas desactivadas nunca aparecen.
 * `medir` recibe de dónde salió (caché o base), para mostrarlo en la respuesta y en la prueba de carga.
 */
export async function consultarDisponibilidad(
  fecha: string,
  empresa: Empresa,
  deps: Deps,
  ahora = new Date(),
  medir: (origen: "cache" | "base") => void = () => {},
): Promise<Disponibilidad> {
  const guardada = esquemaDisponibilidad.safeParse(await deps.cacheDisponibilidad.leer(empresa.id, fecha));
  if (guardada.success) {
    medir("cache");
    return guardada.data;
  }
  medir("base");

  // Todas las lecturas en una sola transacción: en producción, de ~5 s a menos de 1 s.
  const [dia, politicas, medios, perfil] = await deps.leerJunto(empresa, () =>
    Promise.all([
      consultarTurnos(fecha, undefined, empresa, deps),
      deps.politicasDe(empresa).obtener(),
      deps.politicasDe(empresa).mediosDePago(),
      deps.complejoDe(empresa).obtenerPerfil(),
    ]),
  );
  const { desde, hasta } = rangoSeparable(ahora, politicas);

  const disponibilidad: Disponibilidad = {
    ...dia,
    seVendeEnLinea: medios.some((medio) => medio.activo && (medio.tipo === "yape" || medio.tipo === "plin")),
    whatsapp: perfil.whatsapp,
    separableDesde: desde.toISOString(),
    separableHasta: hasta.toISOString(),
  };

  await deps.cacheDisponibilidad.guardar(empresa.id, fecha, disponibilidad);
  return disponibilidad;
}
