"use client";

import { useState, type FormEvent } from "react";
import { AlarmClock, BadgeCheck, Check, Clock, Hourglass, Wallet, X } from "lucide-react";
import { esquemaRechazoPago, formatearSoles, type PagoPorVerificar } from "@pichangaflow/shared";
import { BORDE, PASTILLA, type Color } from "@/components/graficos/paleta";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { BarraApilada } from "@/components/ui/filtro-chips";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { useDecidirPago, usePagosPorVerificar } from "./api";

const NOMBRE_MEDIO = { yape: "Yape", plin: "Plin", efectivo: "Efectivo", culqi: "Tarjeta" } as const;
/** Cada medio con su color: se reconoce de un vistazo de dónde vino el pago. */
const COLOR_MEDIO: Record<keyof typeof NOMBRE_MEDIO, Color> = { yape: "violeta", plin: "cian", efectivo: "verde", culqi: "azul" };

/** Un número del resumen con su ícono de color. */
function Cifra({ icono: Icono, color, titulo, valor }: { icono: typeof Wallet; color: Color; titulo: string; valor: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-borde/70 bg-superficie p-3.5">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", PASTILLA[color])} aria-hidden="true">
        <Icono className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-texto-suave">{titulo}</p>
        <p className="font-titulo text-lg font-bold tabular-nums">{valor}</p>
      </div>
    </div>
  );
}

function hace(minutos: number) {
  if (minutos < 1) return "Recién llegado";
  if (minutos < 60) return `Hace ${minutos} min`;
  return `Hace ${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

/** La captura en miniatura; al tocarla se ve en grande. Solo la ve el personal con sesión. */
function Captura({ id, cliente }: { id: string; cliente: string }) {
  const url = `/api/reservas/${id}/captura`;
  return (
    <Dialogo
      titulo={`Captura del pago de ${cliente}`}
      ancho="lg"
      disparador={
        <button type="button" className="block w-full overflow-hidden rounded-control border border-borde bg-fondo sm:w-36" aria-label={`Ver en grande la captura de ${cliente}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por el back */}
          <img src={url} alt="" className="h-44 w-full object-contain sm:h-36" />
        </button>
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por el back */}
      <img src={url} alt={`Captura del pago de ${cliente}`} className="max-h-[70dvh] w-full rounded-control object-contain" />
    </Dialogo>
  );
}

/** Rechazar pide un motivo: el cliente lo recibe por correo. */
function Rechazar({ id, alTerminar }: { id: string; alTerminar: () => void }) {
  const decidir = useDecidirPago();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = esquemaRechazoPago.safeParse({ motivo: new FormData(evento.currentTarget).get("motivo") });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    setError(undefined);
    decidir.mutate({ id, motivo: datos.data.motivo }, { onSuccess: () => (setAbierto(false), alTerminar()) });
  }

  return (
    <Dialogo
      titulo="Rechazar pago"
      descripcion="La reserva se cancela y el turno queda libre. El cliente recibe el motivo por correo."
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="secundario" tamano="sm">
          <X />
          Rechazar
        </Boton>
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-4">
        {(error ?? decidir.error?.message) && <Aviso tono="error" titulo={error ?? decidir.error?.message ?? ""} />}
        <AreaTexto etiqueta="Motivo" name="motivo" rows={3} maxLength={200} placeholder="Por ejemplo: el monto no coincide con la reserva." required />
        <Boton type="submit" variante="peligro" className="w-full" cargando={decidir.isPending}>
          Rechazar y avisar al cliente
        </Boton>
      </form>
    </Dialogo>
  );
}

function TarjetaPago({ pago }: { pago: PagoPorVerificar }) {
  const { reserva } = pago;
  const decidir = useDecidirPago();
  const cliente = reserva.cliente?.nombre ?? "Cliente";
  const color = COLOR_MEDIO[reserva.pago?.medio ?? "efectivo"];

  return (
    <li className={cn("flex flex-col gap-4 rounded-tarjeta border border-l-4 bg-superficie p-4 transition-shadow hover:shadow-tarjeta sm:flex-row", BORDE[color], pago.atrasado ? "border-error/60 ring-1 ring-error/30" : "border-borde")}>
      {reserva.pago?.tieneCaptura && <Captura id={reserva.id} cliente={cliente} />}
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-texto">{cliente}</p>
            <p className="truncate text-sm text-texto-suave">
              {reserva.cliente?.correo}
              {reserva.cliente?.celular && ` · ${reserva.cliente.celular}`}
            </p>
          </div>
          <Etiqueta tono={pago.atrasado ? "error" : "neutro"}>
            <Clock className="size-3.5" aria-hidden="true" />
            {hace(pago.minutos)}
          </Etiqueta>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-texto-suave">Turno</dt>
            <dd className="font-medium text-texto capitalize">
              {reserva.canchaNombre} · {rangoEnLima(reserva.inicio, reserva.fin)}
            </dd>
          </div>
          <div>
            <dt className="text-texto-suave">Monto esperado</dt>
            <dd className="text-lg font-semibold text-texto tabular-nums">{formatearSoles(reserva.monto)}</dd>
          </div>
          <div>
            <dt className="text-texto-suave">Medio y operación</dt>
            <dd className="font-medium text-texto">
              {reserva.pago ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", PASTILLA[color])}>{NOMBRE_MEDIO[reserva.pago.medio]}</span> : "—"}
              {reserva.pago?.numeroOperacion && <span className="text-texto-suave tabular-nums"> · N.° {reserva.pago.numeroOperacion}</span>}
            </dd>
          </div>
        </dl>
        {decidir.error && <Aviso tono="error" titulo={decidir.error.message} />}
        <div className="flex flex-wrap gap-2">
          <Boton tamano="sm" cargando={decidir.isPending} onClick={() => decidir.mutate({ id: reserva.id })}>
            <Check />
            Confirmar pago
          </Boton>
          <Rechazar id={reserva.id} alTerminar={() => decidir.reset()} />
        </div>
      </div>
    </li>
  );
}

/** Pagos por verificar en vivo (RF-CAJ-02): los que pasan el aviso de la política salen resaltados (RF-PAG-04). */
export function PantallaPagos() {
  const { data, error } = usePagosPorVerificar();
  const atrasados = data?.pagos.filter((pago) => pago.atrasado).length ?? 0;

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Pagos por verificar"
        descripcion="Revisa que el monto llegó a tu Yape o Plin y confirma. La lista se actualiza sola."
        acciones={data && data.pagos.length > 0 && <Etiqueta tono="info">{data.pagos.length} por revisar</Etiqueta>}
      />
      <CuerpoTarjeta className="space-y-4">
        {error && <Aviso tono="error" titulo={error.message} />}
        {!data && !error && <Esqueleto className="h-48" />}
        {atrasados > 0 && data && (
          <Aviso tono="error" titulo={`${atrasados === 1 ? "Un pago lleva" : `${atrasados} pagos llevan`} más de ${data.avisoMin} minutos esperando`}>
            El cliente espera su confirmación. Revisa primero los resaltados.
          </Aviso>
        )}
        {data?.pagos.length === 0 && <EstadoVacio icono={BadgeCheck} titulo="Todo al día" descripcion="Cuando un cliente suba su captura, aparecerá aquí al instante." />}
        {data && data.pagos.length > 0 && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Cifra icono={Hourglass} color="azul" titulo="Por revisar" valor={String(data.pagos.length)} />
              <Cifra icono={Wallet} color="verde" titulo="Monto esperado" valor={formatearSoles(data.pagos.reduce((suma, pago) => suma + pago.reserva.monto, 0))} />
              <Cifra icono={AlarmClock} color={atrasados > 0 ? "coral" : "ambar"} titulo={`Esperan más de ${data.avisoMin} min`} valor={String(atrasados)} />
            </div>
            <BarraApilada
              etiqueta="Pagos por medio"
              partes={(Object.keys(NOMBRE_MEDIO) as (keyof typeof NOMBRE_MEDIO)[]).map((medio) => ({
                nombre: NOMBRE_MEDIO[medio],
                valor: data.pagos.filter((pago) => pago.reserva.pago?.medio === medio).length,
                color: COLOR_MEDIO[medio],
              }))}
            />
          </>
        )}
        {data && data.pagos.length > 0 && (
          <ul className="space-y-3">
            {data.pagos.map((pago) => (
              <TarjetaPago key={pago.reserva.id} pago={pago} />
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
