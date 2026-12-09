"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, ChevronRight, PackageX, Receipt, Wallet } from "lucide-react";
import { ESTADOS_EVENTO, formatearSoles, MEDIOS_REPORTE, ORIGENES_INGRESO, TIPOS_EVENTO, type EstadoEvento, type MedioReporte, type OrigenIngreso, type ResumenDia, type TipoEvento } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useResumenDia } from "./api";

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoCorto = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const dia = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
const horas = (valor: number) => `${valor.toLocaleString("es-PE", { maximumFractionDigits: 1 })} h`;

function Indicador({ titulo, valor, detalle, href, icono, tono = "neutro" }: { titulo: string; valor: ReactNode; detalle: string; href?: string; icono: ReactNode; tono?: "neutro" | "aviso" }) {
  const contenido = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-texto-suave">{titulo}</p>
        <span className={cn("grid size-8 place-items-center rounded-full [&_svg]:size-4", tono === "aviso" ? "bg-aviso-suave text-aviso" : "bg-marca-suave text-marca")}>{icono}</span>
      </div>
      <p className="mt-1 text-3xl font-bold tabular-nums text-texto">{valor}</p>
      <p className="mt-0.5 flex items-center gap-1 text-sm text-texto-suave">
        {detalle}
        {href && <ChevronRight className="size-4" aria-hidden="true" />}
      </p>
    </>
  );
  const clases = "block rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta";
  return href ? (
    <Link href={href} className={cn(clases, "transition-colors hover:border-marca focus-visible:ring-2 focus-visible:ring-marca focus-visible:outline-none")}>
      {contenido}
    </Link>
  ) : (
    <div className={clases}>{contenido}</div>
  );
}

function Ingresos({ ingresos }: { ingresos: ResumenDia["ingresos"] }) {
  const origenes = Object.keys(ORIGENES_INGRESO) as OrigenIngreso[];
  const medios = (Object.keys(MEDIOS_REPORTE) as MedioReporte[]).filter((medio) => medio !== "culqi" || ingresos.porMedio.culqi !== 0);
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Ingresos de hoy" descripcion="Lo cobrado hoy, menos las devoluciones hechas." />
      <CuerpoTarjeta className="grid gap-5 sm:grid-cols-2">
        <dl className="space-y-2 text-sm">
          {origenes.map((origen) => (
            <div key={origen} className="flex justify-between gap-3">
              <dt className="text-texto-suave">{ORIGENES_INGRESO[origen]}</dt>
              <dd className="font-medium tabular-nums">{formatearSoles(ingresos[origen])}</dd>
            </div>
          ))}
          {ingresos.devoluciones !== 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-texto-suave">Devoluciones</dt>
              <dd className="font-medium tabular-nums text-error">{formatearSoles(ingresos.devoluciones)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t border-borde pt-2 text-base">
            <dt className="font-semibold">Total</dt>
            <dd className="font-bold tabular-nums">{formatearSoles(ingresos.total)}</dd>
          </div>
        </dl>
        <dl className="space-y-2 text-sm">
          {medios.map((medio) => (
            <div key={medio} className="flex justify-between gap-3">
              <dt className="text-texto-suave">{MEDIOS_REPORTE[medio]}</dt>
              <dd className="font-medium tabular-nums">{formatearSoles(ingresos.porMedio[medio])}</dd>
            </div>
          ))}
        </dl>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Ocupacion({ canchas }: { canchas: ResumenDia["canchas"] }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Ocupación de hoy" descripcion="Horas reservadas sobre las horas que abre cada cancha." acciones={<Link className="text-sm font-medium text-marca hover:underline" href="/panel/agenda">Ver agenda</Link>} />
      <CuerpoTarjeta>
        {canchas.length === 0 ? (
          <p className="text-sm text-texto-suave">Aún no hay canchas activas.</p>
        ) : (
          <ul className="space-y-4">
            {canchas.map((cancha) => (
              <li key={cancha.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{cancha.nombre}</span>
                  {cancha.cerrada ? (
                    <Etiqueta>Cerrada</Etiqueta>
                  ) : (
                    <span className="tabular-nums text-texto-suave">
                      {horas(cancha.horasReservadas)} de {horas(cancha.horasAbiertas)} · <strong className="text-texto">{cancha.porcentaje} %</strong>
                    </span>
                  )}
                </div>
                <div
                  className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-fondo"
                  role="progressbar"
                  aria-label={`Ocupación de ${cancha.nombre}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={cancha.porcentaje}
                >
                  <div className="h-full rounded-full bg-marca transition-[width]" style={{ width: `${cancha.porcentaje}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Lista({ titulo, vacio, enlace, children }: { titulo: string; vacio: string; enlace: { href: string; texto: string }; children: ReactNode[] }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo={titulo} acciones={<Link className="text-sm font-medium text-marca hover:underline" href={enlace.href}>{enlace.texto}</Link>} />
      <CuerpoTarjeta className="py-3">{children.length === 0 ? <p className="py-2 text-sm text-texto-suave">{vacio}</p> : <ul className="divide-y divide-borde">{children}</ul>}</CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Dashboard del admin: el día del complejo de un vistazo, en vivo (RF-REP-01). */
export function PantallaDashboard() {
  const { data: resumen, isPending, isError } = useResumenDia();

  if (isError) return <Aviso tono="error" titulo="No pudimos cargar el dashboard.">Revisa tu conexión y vuelve a intentarlo.</Aviso>;
  if (isPending)
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando el dashboard">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((clave) => (
            <Esqueleto key={clave} className="h-28" />
          ))}
        </div>
        <Esqueleto className="h-64" />
      </div>
    );

  return (
    <div className="space-y-5">
      <p className="text-sm text-texto-suave first-letter:uppercase">{formatoDia.format(dia(resumen.fecha))} · se actualiza solo</p>
      <section aria-label="Indicadores de hoy" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="Ingresos de hoy" valor={formatearSoles(resumen.ingresos.total)} detalle="Reservas, tienda, eventos y cochera" icono={<Wallet />} />
        <Indicador
          titulo="Pagos por verificar"
          valor={resumen.pagosPorVerificar}
          detalle="Revisar capturas"
          href="/panel/pagos"
          icono={<Receipt />}
          tono={resumen.pagosPorVerificar > 0 ? "aviso" : "neutro"}
        />
        <Indicador titulo="Stock bajo" valor={resumen.stockBajo.length} detalle="Ver inventario" href="/panel/inventario" icono={<PackageX />} tono={resumen.stockBajo.length > 0 ? "aviso" : "neutro"} />
        <Indicador titulo="Próximos eventos" valor={resumen.proximosEventos.length} detalle="En los próximos 7 días" href="/panel/eventos" icono={<CalendarDays />} />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Ocupacion canchas={resumen.canchas} />
        <Ingresos ingresos={resumen.ingresos} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Lista titulo="Stock bajo" vacio="Todos los productos están sobre su stock mínimo." enlace={{ href: "/panel/inventario", texto: "Inventario" }}>
          {resumen.stockBajo.map((producto) => (
            <li key={producto.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{producto.nombre}</span>
              <Etiqueta tono={producto.stock === 0 ? "error" : "aviso"}>
                {producto.stock} de {producto.minimo}
              </Etiqueta>
            </li>
          ))}
        </Lista>
        <Lista titulo="Próximos eventos" vacio="No hay eventos en los próximos 7 días." enlace={{ href: "/panel/eventos", texto: "Calendario" }}>
          {resumen.proximosEventos.map((evento) => (
            <li key={evento.id} className="py-2 text-sm">
              <Link href={`/panel/eventos/${evento.id}`} className="flex items-center justify-between gap-3 hover:underline">
                <span>
                  {TIPOS_EVENTO[evento.tipo as TipoEvento] ?? evento.tipo} · {evento.cliente}
                  <span className="block text-texto-suave">
                    {evento.primerDia === evento.ultimoDia ? formatoCorto.format(dia(evento.primerDia)) : `${formatoCorto.format(dia(evento.primerDia))} al ${formatoCorto.format(dia(evento.ultimoDia))}`}
                  </span>
                </span>
                <Etiqueta tono={evento.estado === "confirmado" ? "exito" : "aviso"}>{ESTADOS_EVENTO[evento.estado as EstadoEvento] ?? evento.estado}</Etiqueta>
              </Link>
            </li>
          ))}
        </Lista>
        <Lista titulo="Turnos de caja abiertos" vacio="Nadie tiene su turno de caja abierto." enlace={{ href: "/panel/cierres", texto: "Cierres de caja" }}>
          {resumen.turnosAbiertos.map((turno) => (
            <li key={turno.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{turno.usuarioNombre}</span>
              <span className="text-texto-suave">desde las {formatoHora.format(new Date(turno.abiertoEn))}</span>
            </li>
          ))}
        </Lista>
      </div>
    </div>
  );
}
