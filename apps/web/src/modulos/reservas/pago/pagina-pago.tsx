"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ImageUp, Timer } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type EstadoReserva, type MedioParaPagar, type Reserva } from "@pichangaflow/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { BotonImagen } from "@/modulos/complejo/boton-imagen";
import { rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { prepararImagen } from "@/modulos/complejo/subir-imagen";
import { useReserva, useSubirCaptura } from "../api";

const TONO_ESTADO: Record<EstadoReserva, "neutro" | "exito" | "aviso" | "error" | "info"> = {
  separada: "aviso",
  por_verificar: "info",
  pagada: "exito",
  vencida: "neutro",
  cancelada: "error",
  no_se_presento: "neutro",
};

const NOMBRE_MEDIO = { yape: "Yape", plin: "Plin" } as const;

/** Segundos que faltan hasta `venceEn`; al llegar a cero, avisa una vez. */
function useSegundosRestantes(venceEn: string | null, alTerminar: () => void) {
  const calcular = () => (venceEn ? Math.max(0, Math.ceil((new Date(venceEn).getTime() - Date.now()) / 1000)) : 0);
  const [segundos, setSegundos] = useState(calcular);

  useEffect(() => {
    if (!venceEn) return;
    const reloj = setInterval(() => {
      const restantes = Math.max(0, Math.ceil((new Date(venceEn).getTime() - Date.now()) / 1000));
      setSegundos(restantes);
      if (restantes === 0) {
        clearInterval(reloj);
        alTerminar();
      }
    }, 1000);
    return () => clearInterval(reloj);
  }, [venceEn, alTerminar]);

  return segundos;
}

function Resumen({ reserva }: { reserva: Reserva }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-texto-suave">Cancha</dt>
        <dd className="font-semibold text-texto">{reserva.canchaNombre}</dd>
      </div>
      <div>
        <dt className="text-texto-suave">Horario</dt>
        <dd className="font-semibold text-texto capitalize">{rangoEnLima(reserva.inicio, reserva.fin)}</dd>
      </div>
      <div>
        <dt className="text-texto-suave">Total</dt>
        <dd className="font-semibold text-texto tabular-nums">{formatearSoles(reserva.monto)}</dd>
      </div>
    </dl>
  );
}

/** El QR del medio elegido, con su número, su titular y el monto a pagar (RF-PAG-01). */
function DatosDelMedio({ medio, monto }: { medio: MedioParaPagar; monto: number }) {
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen de R2, ya optimizada al subirla */}
      <img src={medio.qrUrl} alt={`Código QR de ${NOMBRE_MEDIO[medio.tipo]}`} className="size-48 rounded-control border border-borde bg-white object-contain p-2" />
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-texto-suave">Número</dt>
          <dd className="text-lg font-semibold tabular-nums">{medio.numero}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">A nombre de</dt>
          <dd className="font-medium">{medio.titular}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">Monto exacto</dt>
          <dd className="text-lg font-semibold tabular-nums">{formatearSoles(monto)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Pagar con Yape o Plin y subir la captura antes de que venza (RF-PAG-02). */
function Pagar({ reserva, alVencer }: { reserva: Reserva; alVencer: () => void }) {
  const [medio, setMedio] = useState(reserva.mediosPago[0]?.tipo ?? "yape");
  const [operacion, setOperacion] = useState("");
  const [errorImagen, setErrorImagen] = useState<string>();
  const subir = useSubirCaptura(reserva.id);
  const segundos = useSegundosRestantes(reserva.venceEn, alVencer);
  const elegido = reserva.mediosPago.find((actual) => actual.tipo === medio) ?? reserva.mediosPago[0];
  const reloj = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;

  async function alElegir(archivo: File) {
    setErrorImagen(undefined);
    try {
      subir.mutate({ archivo: await prepararImagen(archivo), medio, operacion });
    } catch (error) {
      setErrorImagen(error instanceof Error ? error.message : "No pudimos leer esa imagen.");
    }
  }

  if (!elegido) return <Aviso tono="error" titulo="Este complejo ya no tiene medios de pago activos. Escríbele por WhatsApp." />;

  return (
    <div className="space-y-5">
      <Aviso tono={segundos <= 60 ? "error" : "aviso"} titulo={`Te quedan ${reloj} para pagar`}>
        Si no subes la captura a tiempo, el turno se libera para otros.
      </Aviso>

      <div className="flex gap-2" role="radiogroup" aria-label="Medio de pago">
        {reserva.mediosPago.map((actual) => (
          <button
            key={actual.tipo}
            type="button"
            role="radio"
            aria-checked={actual.tipo === elegido.tipo}
            onClick={() => setMedio(actual.tipo)}
            className={cn(
              "h-9 rounded-full border px-4 text-sm font-medium transition-colors",
              actual.tipo === elegido.tipo ? "border-marca bg-marca text-white" : "border-borde-fuerte bg-superficie text-texto hover:border-marca",
            )}
          >
            {NOMBRE_MEDIO[actual.tipo]}
          </button>
        ))}
      </div>

      <DatosDelMedio medio={elegido} monto={reserva.monto} />

      <div className="max-w-sm space-y-4">
        <Campo
          etiqueta="Número de operación (opcional)"
          ayuda="Lo ves en tu app al terminar el pago. Ayuda al cajero a encontrarlo."
          value={operacion}
          onChange={(evento) => setOperacion(evento.currentTarget.value)}
          inputMode="text"
          maxLength={30}
        />
        {(errorImagen ?? subir.error?.message) && <Aviso tono="error" titulo={errorImagen ?? subir.error?.message ?? ""} />}
        <BotonImagen variante="principal" alElegir={(archivo) => void alElegir(archivo)} cargando={subir.isPending} disabled={segundos === 0}>
          <ImageUp />
          Subir captura del pago
        </BotonImagen>
      </div>
    </div>
  );
}

function EstadoFinal({ reserva }: { reserva: Reserva }) {
  switch (reserva.estado) {
    case "por_verificar":
      return (
        <Aviso tono="info" titulo="Recibimos tu captura">
          El cajero la revisará en unos minutos. Esta página se actualiza sola cuando la confirme.
        </Aviso>
      );
    case "pagada":
      return <Aviso tono="exito" titulo="¡Reserva pagada! Te esperamos en la cancha." />;
    case "vencida":
      return (
        <Aviso tono="error" titulo="El tiempo para pagar terminó">
          El turno se liberó. Si sigue libre, puedes separarlo otra vez.
          <Boton comoHijo variante="secundario" className="mt-3">
            <Link href="/">Ver disponibilidad</Link>
          </Boton>
        </Aviso>
      );
    case "cancelada":
      return <Aviso tono="error" titulo="Reserva cancelada">{reserva.motivo}</Aviso>;
    default:
      return null;
  }
}

export function PaginaPago({ id }: { id: string }) {
  const cliente = useQueryClient();
  const { data: reserva, error } = useReserva(id);
  const alVencer = useCallback(() => void cliente.invalidateQueries({ queryKey: ["reserva", id] }), [cliente, id]);

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!reserva) return <Esqueleto className="h-96" />;

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Tu reserva"
        descripcion={reserva.estado === "separada" ? "Paga con Yape o Plin y sube la captura." : "Así va tu reserva."}
        acciones={<Etiqueta tono={TONO_ESTADO[reserva.estado]}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>}
      />
      <CuerpoTarjeta className="space-y-6">
        <Resumen reserva={reserva} />
        {reserva.estado === "separada" ? <Pagar reserva={reserva} alVencer={alVencer} /> : <EstadoFinal reserva={reserva} />}
        <p className="flex items-center gap-1.5 text-xs text-texto-suave">
          <Timer className="size-3.5" aria-hidden="true" />
          Los cambios de tu reserva aparecen aquí en vivo.
        </p>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
