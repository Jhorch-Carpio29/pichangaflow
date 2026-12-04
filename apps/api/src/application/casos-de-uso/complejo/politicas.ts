import { LIMITES_IMAGEN, type DatosMedioPago, type MedioPago, type Politicas, type TipoMedioPago } from "@pichangaflow/shared";
import { claveDeArchivo, urlDeArchivo, validarImagen } from "../../../domain/complejo/imagenes";
import { validarActivacion } from "../../../domain/complejo/politicas";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { MedioPagoGuardado } from "../../puertos/complejo";
import { registrarCambio, type Contexto } from "./cambios";

type Deps = Pick<Dependencias, "politicasDe" | "archivos" | "complejoDe" | "cachePublica">;

const aMedioPago = ({ qrClave, ...medio }: MedioPagoGuardado): MedioPago => ({ ...medio, qrUrl: urlDeArchivo(qrClave) });

export function obtenerPoliticas(empresa: Empresa, deps: Pick<Deps, "politicasDe">): Promise<Politicas> {
  return deps.politicasDe(empresa).obtener();
}

/** Tiempos y plazos que usarán las reservas, los pagos y los eventos (RF-CFG-09). */
export async function guardarPoliticas(politicas: Politicas, contexto: Contexto, deps: Deps): Promise<void> {
  const repositorio = deps.politicasDe(contexto.empresa);
  const antes = await repositorio.obtener();

  await repositorio.guardar(politicas);
  await registrarCambio(contexto, "politicas.editar", { antes, despues: politicas }, deps);
}

export async function listarMediosPago(empresa: Empresa, deps: Pick<Deps, "politicasDe">): Promise<MedioPago[]> {
  return (await deps.politicasDe(empresa).mediosDePago()).map(aMedioPago);
}

async function exigirMedio(tipo: TipoMedioPago, empresa: Empresa, deps: Pick<Deps, "politicasDe">): Promise<MedioPagoGuardado> {
  const medio = (await deps.politicasDe(empresa).mediosDePago()).find((actual) => actual.tipo === tipo);
  if (!medio) throw new ErrorDeNegocio("recurso_no_encontrado", "Ese medio de pago no existe.");
  return medio;
}

/** Número, titular y si está activo. Solo se activa con QR, número y titular (RF-CFG-10). */
export async function guardarMedioPago(tipo: TipoMedioPago, datos: DatosMedioPago, contexto: Contexto, deps: Deps): Promise<void> {
  const medio = await exigirMedio(tipo, contexto.empresa, deps);

  validarActivacion(tipo, datos, medio.qrClave);

  await deps.politicasDe(contexto.empresa).guardarMedio(tipo, datos);
  await registrarCambio(contexto, "medio_pago.editar", { antes: aMedioPago(medio), despues: { tipo, ...datos } }, deps);
}

/** El QR que el cliente escanea para pagar. Reemplaza al anterior y lo borra del almacén. */
export async function cambiarQrMedioPago(tipo: TipoMedioPago, bytes: Uint8Array, contexto: Contexto, deps: Deps): Promise<{ qrUrl: string }> {
  if (tipo === "culqi") throw new ErrorDeNegocio("accion_no_permitida", "El pago con tarjeta no usa código QR.");

  const medio = await exigirMedio(tipo, contexto.empresa, deps);
  const { tipo: tipoImagen, extension } = validarImagen(bytes, LIMITES_IMAGEN.pesoLogo);
  const clave = claveDeArchivo(contexto.empresa.id, "pagos", crypto.randomUUID(), extension);

  await deps.archivos.guardar(clave, bytes, tipoImagen);
  await deps.politicasDe(contexto.empresa).guardarQr(tipo, clave);
  if (medio.qrClave) await deps.archivos.borrar(medio.qrClave);

  await registrarCambio(contexto, "medio_pago.qr", { antes: medio.qrClave, despues: clave }, deps);

  return { qrUrl: urlDeArchivo(clave) as string };
}
