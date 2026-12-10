"use client";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, Music, PartyPopper, Sparkles, Trophy } from "lucide-react";
import { ESTADOS_EVENTO, formatearSoles, TIPOS_EVENTO, type EstadoEvento, type Evento, type TipoEvento } from "@pichangaflow/shared";
import { BORDE, DEGRADADO, FONDO, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Etiqueta } from "@/components/ui/etiqueta";
import { cn } from "@/lib/cn";
import { useSesion } from "@/modulos/acceso/api";
import { useAjustarTotal, useDetalleEvento } from "./api";

export const TONO_EVENTO: Record<EstadoEvento, "exito" | "aviso" | "info" | "neutro" | "error"> = {
  solicitado: "info",
  aprobado: "aviso",
  confirmado: "exito",
  finalizado: "neutro",
  rechazado: "error",
  cancelado: "error",
};

/** Cada tipo de evento con su color e ícono: se distinguen en la lista de un vistazo. */
export const ESTILO_EVENTO: Record<TipoEvento, { color: Color; icono: typeof Trophy }> = {
  campeonato: { color: "ambar", icono: Trophy },
  concierto: { color: "violeta", icono: Music },
  corporativo: { color: "azul", icono: Briefcase },
  celebracion: { color: "coral", icono: PartyPopper },
  otro: { color: "cian", icono: Sparkles },
};

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dia = (fecha: string) => formatoDia.format(new Date(`${fecha}T00:00:00Z`));

export const fechasDelEvento = (evento: Pick<Evento, "primerDia" | "ultimoDia" | "dias">) =>
  evento.primerDia === evento.ultimoDia ? dia(evento.primerDia) : `${dia(evento.primerDia)} al ${dia(evento.ultimoDia)} · ${evento.dias} días`;

const espacios = (evento: Evento) => (evento.complejoCompleto ? "Todo el complejo" : evento.canchas.map(({ nombre }) => nombre).join(", "));

/** Cambiar el total acordado siempre deja un motivo (RF-EVE-04). */
function AjustarTotal({ evento }: { evento: Evento }) {
  const [abierto, setAbierto] = useState(false);
  const [total, setTotal] = useState("");
  const [motivo, setMotivo] = useState(evento.totalCalculado === 0 ? "Precio acordado con el cliente" : "");
  const ajustar = useAjustarTotal(evento.id);

  return (
    <Dialogo
      titulo="Ajustar total"
      descripcion={evento.totalCalculado === 0 ? "Esos espacios no tienen tarifa por día: escribe el total que acordaron con el cliente." : `Calculado: ${formatearSoles(evento.totalCalculado)}. Pagado: ${formatearSoles(evento.pagado)}.`}
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), ajustar.reset())}
      disparador={
        <Boton variante="secundario" tamano="sm">
          Ajustar total
        </Boton>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          ajustar.mutate({ total: Math.round(Number(total.replace(",", ".")) * 100), motivo }, { onSuccess: () => setAbierto(false) });
        }}
      >
        <Campo etiqueta="Nuevo total (S/)" name="total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.currentTarget.value)} />
        <Campo etiqueta="Motivo" name="motivo" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
        {ajustar.error && <Aviso tono="error" titulo={ajustar.error.message} />}
        <Boton type="submit" className="w-full" cargando={ajustar.isPending}>
          Guardar total
        </Boton>
      </form>
    </Dialogo>
  );
}

const formatoHora = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** Choques con reservas, cierres o bloqueos de una solicitud (RF-EVE-05). */
export function Choques({ id }: { id: string }) {
  const { data } = useDetalleEvento(id);
  if (!data) return null;
  if (data.choques.length === 0) return <p className="text-sm text-exito">Sin choques: los días están libres.</p>;
  return (
    <Aviso tono="aviso" titulo={`${data.choques.length} choque(s) por resolver`}>
      <ul className="mt-1 list-disc pl-5">
        {data.choques.map((choque) => (
          <li key={`${choque.tipo}-${choque.id}`}>
            {choque.canchaNombre ? `${choque.canchaNombre}: ` : ""}
            {choque.detalle}
            {choque.tipo !== "cierre" && <span className="text-texto-suave"> · {formatoHora.format(new Date(choque.inicio))}</span>}
          </li>
        ))}
      </ul>
    </Aviso>
  );
}

export function TarjetaEvento({ evento, conChoques = false, conDetalle = true }: { evento: Evento; conChoques?: boolean; conDetalle?: boolean }) {
  const { data: sesion } = useSesion();
  const ajustable = sesion?.rol === "admin_empresa" && (evento.estado === "solicitado" || evento.estado === "aprobado" || evento.estado === "confirmado");
  const { color, icono: Icono } = ESTILO_EVENTO[evento.tipo];
  const avance = evento.total > 0 ? Math.min(100, Math.round((evento.pagado / evento.total) * 100)) : 0;
  return (
    <li className={cn("space-y-3 rounded-tarjeta border border-l-4 border-borde bg-superficie p-4 transition-shadow hover:shadow-tarjeta", BORDE[color])}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-xl text-white shadow-tarjeta", DEGRADADO[color])} aria-hidden="true">
          <Icono className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-texto capitalize">{fechasDelEvento(evento)}</p>
          <p className="text-sm text-texto-suave">
            {TIPOS_EVENTO[evento.tipo]} · {espacios(evento)} · {evento.asistentes} asistentes
          </p>
          <p className="text-sm text-texto-suave">
            {evento.cliente.nombre} · {evento.contacto.nombre} {evento.contacto.celular}
          </p>
        </div>
        <Etiqueta tono={TONO_EVENTO[evento.estado]}>{ESTADOS_EVENTO[evento.estado]}</Etiqueta>
      </div>
      {evento.total > 0 && (
        <div
          className="h-2 overflow-hidden rounded-full bg-fondo"
          role="progressbar"
          aria-label="Pagado del total"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={avance}
        >
          <div className={cn("h-full rounded-full", FONDO[color])} style={{ width: `${avance}%` }} />
        </div>
      )}
      {evento.comentario && <p className="text-sm text-texto-suave">“{evento.comentario}”</p>}
      {conChoques && <Choques id={evento.id} />}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borde pt-3">
        <p className="text-sm text-texto-suave">
          Total <span className="font-semibold text-texto tabular-nums">{evento.total === 0 ? "Por definir" : formatearSoles(evento.total)}</span> · Pagado <span className="tabular-nums">{formatearSoles(evento.pagado)}</span> · Saldo{" "}
          <span className="tabular-nums">{formatearSoles(evento.saldo)}</span>
          {evento.motivoAjuste && <> · Ajuste: {evento.motivoAjuste}</>}
        </p>
        <div className="flex flex-wrap gap-2">
          {ajustable && <AjustarTotal evento={evento} />}
          {conDetalle && (
            <Boton comoHijo variante={evento.estado === "solicitado" ? "principal" : "secundario"} tamano="sm">
              <Link href={`/panel/eventos/${evento.id}`}>{evento.estado === "solicitado" ? "Revisar" : "Ver detalle"}</Link>
            </Boton>
          )}
        </div>
      </div>
    </li>
  );
}
