"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, CalendarPlus, ClipboardList, Clock, PackageX, Receipt, Store, TrendingUp, Wallet } from "lucide-react";
import { ESTADOS_EVENTO, formatearSoles, MEDIOS_REPORTE, ORIGENES_INGRESO, TIPOS_EVENTO, type EstadoEvento, type MedioReporte, type OrigenIngreso, type ReporteIngresos, type ResumenDia, type TipoEvento } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { Area, Leyenda } from "@/components/graficos/area";
import { Dona } from "@/components/graficos/dona";
import { MiniLinea } from "@/components/graficos/mini-linea";
import { colorNumero, FONDO, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Indicador } from "@/components/ui/indicador";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { inicialesDe } from "@/lib/iniciales";
import { useIngresos, useResumenDia } from "./api";

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoCorto = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const dia = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
const restarDias = (fecha: string, dias: number) => new Date(dia(fecha).getTime() - dias * 86_400_000).toISOString().slice(0, 10);
const horas = (valor: number) => `${valor.toLocaleString("es-PE", { maximumFractionDigits: 1 })} h`;
const solesCortos = (centimos: number) => `S/ ${(centimos / 100).toLocaleString("es-PE", { notation: "compact", maximumFractionDigits: 1 })}`;

/** Un color fijo por origen y por medio de pago, el mismo en todos los gráficos. */
const COLOR_ORIGEN: Record<OrigenIngreso, Color> = { reservas: "violeta", tienda: "cian", eventos: "ambar", cochera: "verde" };
const COLOR_MEDIO: Record<MedioReporte, Color> = { efectivo: "verde", yape: "violeta", plin: "cian", culqi: "azul" };
const DIAS_TENDENCIA = 14;

function Bienvenida({ resumen }: { resumen: ResumenDia }) {
  const abiertas = resumen.canchas.filter((cancha) => !cancha.cerrada);
  const reservadas = abiertas.reduce((suma, cancha) => suma + cancha.horasReservadas, 0);
  const datos = [
    { nombre: "Horas reservadas", valor: horas(reservadas) },
    { nombre: "Canchas abiertas", valor: `${abiertas.length} de ${resumen.canchas.length}` },
    { nombre: "Cajas abiertas", valor: resumen.turnosAbiertos.length },
  ];
  const accesos = [
    { href: "/panel/reservas/nueva", nombre: "Nueva reserva", icono: CalendarPlus },
    { href: "/panel/agenda", nombre: "Agenda", icono: ClipboardList },
    { href: "/panel/tienda", nombre: "Tienda", icono: Store },
  ];

  return (
    <section aria-label="Resumen del día" className="degradado-bienvenida relative overflow-hidden rounded-tarjeta p-6 text-white shadow-flotante sm:p-7">
      <span className="pointer-events-none absolute -right-16 -bottom-24 size-64 rounded-full border-[28px] border-white/10" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-sm font-medium text-white/80 first-letter:uppercase">{formatoDia.format(dia(resumen.fecha))}</p>
          <p className="mt-1 font-titulo text-2xl font-semibold sm:text-[1.75rem]">Así va tu complejo hoy</p>
          <p className="mt-1 text-sm text-white/80">Todo se actualiza solo cuando el personal cobra, reserva o vende.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {accesos.map(({ href, nombre, icono: Icono }) => (
              <Link key={href} href={href} className="inline-flex h-9 items-center gap-2 rounded-control bg-white/15 px-3.5 text-sm font-semibold backdrop-blur transition-colors hover:bg-white hover:text-[#4f46c8] focus-visible:outline-white">
                <Icono className="size-4" aria-hidden="true" />
                {nombre}
              </Link>
            ))}
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          {datos.map((dato) => (
            <div key={dato.nombre} className="rounded-xl bg-white/12 px-3 py-2.5 backdrop-blur sm:px-4">
              <dt className="text-xs text-white/80">{dato.nombre}</dt>
              <dd className="mt-0.5 font-titulo text-lg font-semibold tabular-nums">{dato.valor}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** Ingresos de los últimos 14 días: alimentan la mini línea y el gráfico de áreas. */
type EstadoTendencia = { data?: ReporteIngresos; isPending: boolean; isError: boolean };

function Tendencia({ tendencia: { data, isError } }: { tendencia: EstadoTendencia }) {
  const origenes = Object.keys(ORIGENES_INGRESO) as OrigenIngreso[];

  return (
    <Tarjeta className="lg:col-span-2">
      <EncabezadoTarjeta
        titulo="Ingresos de los últimos 14 días"
        descripcion="Cuánto entró cada día, por origen."
        acciones={
          <Link className="text-sm font-semibold text-marca hover:underline" href="/panel/reportes">
            Ver reportes
          </Link>
        }
      />
      <CuerpoTarjeta>
        {isError ? (
          <p className="py-16 text-center text-sm text-texto-suave">No pudimos cargar la tendencia. Revisa tu conexión.</p>
        ) : !data ? (
          <Esqueleto className="h-60" />
        ) : (
          <>
            <Leyenda className="mb-3" elementos={origenes.map((origen) => ({ nombre: ORIGENES_INGRESO[origen], color: COLOR_ORIGEN[origen], valor: formatearSoles(data.total[origen]) }))} />
            <Area
              titulo="Ingresos por día de los últimos 14 días"
              etiquetas={data.periodos.map((periodo) => formatoCorto.format(dia(periodo.inicio)))}
              series={origenes.map((origen) => ({ nombre: ORIGENES_INGRESO[origen], color: COLOR_ORIGEN[origen], valores: data.periodos.map((periodo) => periodo[origen]) }))}
              formatear={formatearSoles}
              formatearEje={solesCortos}
            />
          </>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function IndicadorIngresos({ resumen, tendencia: { data } }: { resumen: ResumenDia; tendencia: EstadoTendencia }) {
  const totales = data?.periodos.map((periodo) => periodo.total) ?? [];
  const ayer = totales.at(-2);
  const cambio = ayer ? Math.round(((resumen.ingresos.total - ayer) / ayer) * 100) : null;

  return (
    <Indicador
      titulo="Ingresos de hoy"
      valor={formatearSoles(resumen.ingresos.total)}
      detalle={cambio === null ? "Reservas, tienda, eventos y cochera" : "frente a ayer"}
      tendencia={cambio === null ? undefined : { texto: `${cambio > 0 ? "+" : ""}${cambio} %`, sube: cambio >= 0 }}
      icono={<Wallet />}
      color="violeta"
      variante="destacado"
      grafico={<MiniLinea valores={totales} color="blanco" className="h-10 w-24 shrink-0" />}
    />
  );
}

function Ocupacion({ canchas }: { canchas: ResumenDia["canchas"] }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Ocupación por cancha"
        descripcion="Horas reservadas sobre las que abre."
        acciones={
          <Link className="text-sm font-semibold text-marca hover:underline" href="/panel/agenda">
            Agenda
          </Link>
        }
      />
      <CuerpoTarjeta>
        {canchas.length === 0 ? (
          <p className="text-sm text-texto-suave">Aún no hay canchas activas.</p>
        ) : (
          <ul className="space-y-4">
            {canchas.map((cancha, indice) => {
              const color = colorNumero(indice);
              return (
                <li key={cancha.id} className="flex items-center gap-3">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-xs font-bold", PASTILLA[color])} aria-hidden="true">
                    {indice + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-semibold">{cancha.nombre}</span>
                      {cancha.cerrada ? (
                        <Etiqueta>Cerrada</Etiqueta>
                      ) : (
                        <span className="text-xs whitespace-nowrap text-texto-suave tabular-nums">
                          {horas(cancha.horasReservadas)} de {horas(cancha.horasAbiertas)} · <strong className="text-texto">{cancha.porcentaje} %</strong>
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-1.5 h-2 overflow-hidden rounded-full bg-fondo"
                      role="progressbar"
                      aria-label={`Ocupación de ${cancha.nombre}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={cancha.porcentaje}
                    >
                      <div className={cn("h-full rounded-full transition-[width] duration-700", FONDO[color])} style={{ width: `${cancha.porcentaje}%` }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Lista({ titulo, descripcion, vacio, enlace, children }: { titulo: string; descripcion?: string; vacio: string; enlace: { href: string; texto: string }; children: ReactNode[] }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo={titulo}
        descripcion={descripcion}
        acciones={
          <Link className="text-sm font-semibold text-marca hover:underline" href={enlace.href}>
            {enlace.texto}
          </Link>
        }
      />
      <CuerpoTarjeta className="py-3">{children.length === 0 ? <p className="py-3 text-sm text-texto-suave">{vacio}</p> : <ul className="divide-y divide-borde/70">{children}</ul>}</CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Pide la tendencia de 14 días cuando ya se conoce la fecha de hoy. */
function DashboardEnVivo({ resumen }: { resumen: ResumenDia }) {
  const tendencia = useIngresos({ desde: restarDias(resumen.fecha, DIAS_TENDENCIA - 1), hasta: resumen.fecha, agrupar: "dia" });
  return <VistaDashboard resumen={resumen} tendencia={tendencia} />;
}

/** Dashboard del admin: el día del complejo de un vistazo, en vivo (RF-REP-01). */
export function PantallaDashboard() {
  const { data: resumen, isPending, isError } = useResumenDia();

  if (isError) return <Aviso tono="error" titulo="No pudimos cargar el dashboard.">Revisa tu conexión y vuelve a intentarlo.</Aviso>;
  if (isPending)
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando el dashboard">
        <Esqueleto className="h-44" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((clave) => (
            <Esqueleto key={clave} className="h-32" />
          ))}
        </div>
        <Esqueleto className="h-72" />
      </div>
    );

  return <DashboardEnVivo resumen={resumen} />;
}

/** El dashboard ya con datos; la vista previa lo usa con datos de ejemplo. */
export function VistaDashboard({ resumen, tendencia }: { resumen: ResumenDia; tendencia: EstadoTendencia }) {
  const abiertas = resumen.canchas.filter((cancha) => !cancha.cerrada);
  const horasAbiertas = abiertas.reduce((suma, cancha) => suma + cancha.horasAbiertas, 0);
  const ocupacion = horasAbiertas ? Math.round((abiertas.reduce((suma, cancha) => suma + cancha.horasReservadas, 0) / horasAbiertas) * 100) : 0;
  const medios = (Object.keys(MEDIOS_REPORTE) as MedioReporte[]).filter((medio) => medio !== "culqi" || resumen.ingresos.porMedio.culqi !== 0);
  const origenes = Object.keys(ORIGENES_INGRESO) as OrigenIngreso[];

  return (
    <div className="space-y-5">
      <Bienvenida resumen={resumen} />

      <section aria-label="Indicadores de hoy" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <IndicadorIngresos resumen={resumen} tendencia={tendencia} />
        <Indicador
          titulo="Ocupación de hoy"
          valor={`${ocupacion} %`}
          detalle={`${abiertas.length} canchas abiertas`}
          icono={<TrendingUp />}
          color="cian"
          variante="destacado"
          grafico={<Anillo porcentaje={ocupacion} color="blanco" etiqueta="Ocupación promedio de hoy" tamano={52} grosor={10} />}
        />
        <Indicador titulo="Pagos por verificar" valor={resumen.pagosPorVerificar} detalle="Revisar capturas" href="/panel/pagos" icono={<Receipt />} color="ambar" variante="destacado" />
        <Indicador titulo="Stock bajo" valor={resumen.stockBajo.length} detalle="Ver inventario" href="/panel/inventario" icono={<PackageX />} color="coral" variante="destacado" />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <Tendencia tendencia={tendencia} />
        <Tarjeta>
          <EncabezadoTarjeta titulo="Cobrado hoy por medio" descripcion="Efectivo, billeteras y tarjeta." />
          <CuerpoTarjeta>
            <Dona
              titulo="Cobrado hoy por medio de pago"
              porciones={medios.map((medio) => ({ nombre: MEDIOS_REPORTE[medio], valor: resumen.ingresos.porMedio[medio], color: COLOR_MEDIO[medio] }))}
              formatear={formatearSoles}
              className="sm:flex-col"
            />
          </CuerpoTarjeta>
        </Tarjeta>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Ocupacion canchas={resumen.canchas} />
        <Tarjeta>
          <EncabezadoTarjeta titulo="Ingresos de hoy por origen" descripcion="Lo cobrado hoy, menos devoluciones." />
          <CuerpoTarjeta>
            <ul className="space-y-3.5">
              {origenes.map((origen) => {
                const parte = resumen.ingresos.total > 0 ? Math.max(0, Math.round((resumen.ingresos[origen] / resumen.ingresos.total) * 100)) : 0;
                return (
                  <li key={origen}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 text-texto-suave">
                        <span className={cn("size-2.5 rounded-full", FONDO[COLOR_ORIGEN[origen]])} aria-hidden="true" />
                        {ORIGENES_INGRESO[origen]}
                      </span>
                      <span className="font-semibold tabular-nums">{formatearSoles(resumen.ingresos[origen])}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fondo" aria-hidden="true">
                      <div className={cn("h-full rounded-full", FONDO[COLOR_ORIGEN[origen]])} style={{ width: `${parte}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <dl className="mt-5 space-y-1.5 border-t border-borde pt-4 text-sm">
              {resumen.ingresos.devoluciones !== 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-texto-suave">Devoluciones</dt>
                  <dd className="font-semibold text-error tabular-nums">{formatearSoles(resumen.ingresos.devoluciones)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3 text-base">
                <dt className="font-semibold">Total</dt>
                <dd className="font-bold tabular-nums">{formatearSoles(resumen.ingresos.total)}</dd>
              </div>
            </dl>
          </CuerpoTarjeta>
        </Tarjeta>
        <Lista titulo="Cajas abiertas" descripcion="Personal con turno de caja." vacio="Nadie tiene su turno de caja abierto." enlace={{ href: "/panel/cierres", texto: "Cierres" }}>
          {resumen.turnosAbiertos.map((turno, indice) => (
            <li key={turno.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold", PASTILLA[colorNumero(indice + 1)])} aria-hidden="true">
                {inicialesDe(turno.usuarioNombre)}
              </span>
              <span className="flex-1 font-medium">{turno.usuarioNombre}</span>
              <span className="flex items-center gap-1 text-xs text-texto-suave">
                <Clock className="size-3.5" aria-hidden="true" />
                desde {formatoHora.format(new Date(turno.abiertoEn))}
              </span>
            </li>
          ))}
        </Lista>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Lista titulo="Stock bajo" descripcion="Productos bajo su stock mínimo." vacio="Todos los productos están sobre su stock mínimo." enlace={{ href: "/panel/inventario", texto: "Inventario" }}>
          {resumen.stockBajo.map((producto) => (
            <li key={producto.id} className="flex items-center gap-3 py-2.5 text-sm">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", producto.stock === 0 ? "bg-error-suave text-error" : "bg-aviso-suave text-aviso")} aria-hidden="true">
                <PackageX className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{producto.nombre}</p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fondo" aria-hidden="true">
                  <div className={cn("h-full rounded-full", producto.stock === 0 ? "bg-error" : "bg-ambar")} style={{ width: `${Math.min(100, (producto.stock / Math.max(1, producto.minimo)) * 100)}%` }} />
                </div>
              </div>
              <Etiqueta tono={producto.stock === 0 ? "error" : "aviso"}>
                {producto.stock} de {producto.minimo}
              </Etiqueta>
            </li>
          ))}
        </Lista>
        <Lista titulo="Próximos eventos" descripcion="En los próximos 7 días." vacio="No hay eventos en los próximos 7 días." enlace={{ href: "/panel/eventos", texto: "Calendario" }}>
          {resumen.proximosEventos.map((evento) => (
            <li key={evento.id} className="py-2.5 text-sm">
              <Link href={`/panel/eventos/${evento.id}`} className="flex items-center gap-3 hover:underline">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", PASTILLA.violeta)} aria-hidden="true">
                  <CalendarDays className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {TIPOS_EVENTO[evento.tipo as TipoEvento] ?? evento.tipo} · {evento.cliente}
                  </span>
                  <span className="block text-xs text-texto-suave">
                    {evento.primerDia === evento.ultimoDia ? formatoCorto.format(dia(evento.primerDia)) : `${formatoCorto.format(dia(evento.primerDia))} al ${formatoCorto.format(dia(evento.ultimoDia))}`}
                  </span>
                </span>
                <Etiqueta tono={evento.estado === "confirmado" ? "exito" : "aviso"}>{ESTADOS_EVENTO[evento.estado as EstadoEvento] ?? evento.estado}</Etiqueta>
              </Link>
            </li>
          ))}
        </Lista>
      </div>
    </div>
  );
}
