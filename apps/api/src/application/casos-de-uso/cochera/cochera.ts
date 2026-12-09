import { FORMA_PLACA, normalizarPlaca, type Cochera, ConfiguracionCochera, CuentaCochera, Estadia, NuevoIngreso, SalidaCochera, SalidaRegistrada } from "@pichangaflow/shared";
import { calcularVuelto } from "../../../domain/caja/caja";
import { minutosDeEstadia, montoDeEstadia } from "../../../domain/cochera/cochera";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { EstadiaGuardada } from "../../puertos/cochera";
import type { ContextoReserva } from "../reservas/comun";

type Deps = Pick<Dependencias, "cocheraDe" | "sala">;

/** La maneja el garitero en la entrada; el admin la configura y también puede atenderla (FR-028). */
const ATIENDEN = ["admin_empresa", "garitero"];
const NO_ENCONTRADA = "No encontramos ese vehículo.";

function exigirAtiende(contexto: ContextoReserva) {
  if (!ATIENDEN.includes(contexto.rol)) throw new ErrorDeNegocio("sin_permiso", "La cochera la atienden el garitero y el administrador.");
}

const aEstadia = (estadia: EstadiaGuardada): Estadia => ({
  id: estadia.id,
  placa: estadia.placa,
  tipo: estadia.tipo,
  reservaId: estadia.reservaId,
  reserva: estadia.reserva,
  ingreso: estadia.ingreso.toISOString(),
  salida: estadia.salida?.toISOString() ?? null,
  minutos: estadia.minutos,
  monto: estadia.monto,
  medio: estadia.medio,
});

/** Horas iniciadas, menos las gratis si viene con una reserva pagada de hoy (FR-025). */
function cuenta(estadia: EstadiaGuardada, configuracion: ConfiguracionCochera, ahora: Date): CuentaCochera {
  const minutos = minutosDeEstadia(estadia.ingreso, ahora);
  const horas = Math.max(1, Math.ceil(minutos / 60));
  const horasGratis = estadia.reservaPagada ? Math.min(horas, configuracion.horasGratis) : 0;
  return { minutos, horas, horasGratis, monto: montoDeEstadia({ minutos, tarifaHora: configuracion.tarifaHora, horasGratis: configuracion.horasGratis, conReserva: estadia.reservaPagada }) };
}

/** Configuración, libres y vehículos adentro (FR-024). */
export async function verCochera(contexto: ContextoReserva, deps: Pick<Dependencias, "cocheraDe">): Promise<Cochera> {
  exigirAtiende(contexto);
  const repositorio = deps.cocheraDe(contexto.empresa);
  const [configuracion, adentro] = await Promise.all([repositorio.configuracion(), repositorio.adentro()]);
  return { configuracion, ocupados: adentro.length, libres: Math.max(0, configuracion.espacios - adentro.length), adentro: adentro.map(aEstadia) };
}

/** El admin fija espacios, tarifa por hora y horas gratis con reserva (FR-023). */
export async function configurarCochera(datos: ConfiguracionCochera, contexto: ContextoReserva, deps: Deps): Promise<Cochera> {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador configura la cochera.");
  await deps.cocheraDe(contexto.empresa).configurar(datos, contexto.usuario.id);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "cochera" });
  return verCochera(contexto, deps);
}

/** Entra un vehículo: ocupa un espacio si hay y la placa no está adentro (FR-024). */
export async function registrarIngreso(datos: NuevoIngreso, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Estadia> {
  exigirAtiende(contexto);
  const placa = normalizarPlaca(datos.placa);
  if (!FORMA_PLACA.test(placa)) throw new ErrorDeNegocio("datos_invalidos", "Revisa la placa.");
  const { estadia, nueva } = await deps.cocheraDe(contexto.empresa).ingresar({
    id: datos.id,
    placa,
    tipo: datos.tipo,
    reservaId: datos.reservaId ?? null,
    usuarioId: contexto.usuario.id,
    hoy: hoyEnLima(ahora),
  });
  if (nueva) await deps.sala.avisar(contexto.empresa.id, { tipo: "cochera" });
  return aEstadia(estadia);
}

/** Lo que se cobraría si sale ahora, para mostrarlo antes de confirmar. */
export async function cuentaDeSalida(id: string, contexto: ContextoReserva, deps: Pick<Dependencias, "cocheraDe">, ahora = new Date()): Promise<CuentaCochera> {
  exigirAtiende(contexto);
  const repositorio = deps.cocheraDe(contexto.empresa);
  const estadia = await repositorio.buscar(id);
  if (!estadia) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  if (estadia.salida) throw new ErrorDeNegocio("transicion_invalida", "Ese vehículo ya salió.");
  return cuenta(estadia, await repositorio.configuracion(), ahora);
}

/**
 * Sale un vehículo: se cobra en el turno de caja de quien registra la salida, o sale gratis si el monto es 0
 * (FR-025). Repetirla no cobra otra vez.
 */
export async function registrarSalida(id: string, datos: SalidaCochera, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<SalidaRegistrada> {
  exigirAtiende(contexto);
  let vuelto: number | null = null;
  const salida = await deps.cocheraDe(contexto.empresa).salir(id, {
    usuarioId: contexto.usuario.id,
    ahora,
    medio: datos.medio ?? "efectivo",
    numeroOperacion: datos.medio && datos.medio !== "efectivo" ? (datos.operacion ?? null) : null,
    cobrar: (estadia, configuracion) => {
      const { minutos, monto } = cuenta(estadia, configuracion, ahora);
      if (monto > 0) {
        if (!datos.medio) throw new ErrorDeNegocio("datos_invalidos", "Elige el medio de pago.");
        vuelto = calcularVuelto(monto, datos.medio, datos.recibido);
      }
      return { minutos, monto };
    },
  });
  if (!salida) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  if (salida.nueva) {
    await deps.sala.avisar(contexto.empresa.id, { tipo: "cochera" });
    if ((salida.estadia.monto ?? 0) > 0) await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
  }
  return { estadia: aEstadia(salida.estadia), vuelto: salida.nueva ? vuelto : null };
}
