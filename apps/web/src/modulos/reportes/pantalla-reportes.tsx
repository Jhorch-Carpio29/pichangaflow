"use client";

import { useState } from "react";
import { BarChart3, CalendarCheck, Car, Download, PartyPopper, Printer, ShoppingBag } from "lucide-react";
import {
  AGRUPACIONES,
  esquemaFiltrosReporte,
  formatearSoles,
  MAXIMO_DIAS_REPORTE,
  MEDIOS_REPORTE,
  ORIGENES_INGRESO,
  type Agrupacion,
  type FiltrosReporte,
  type MedioReporte,
  type OrigenIngreso,
  type ReporteIngresos,
} from "@pichangaflow/shared";
import { Barras } from "@/components/graficos/barras";
import { Dona } from "@/components/graficos/dona";
import { MapaCalor } from "@/components/graficos/mapa-calor";
import { colorNumero, FONDO, type Color } from "@/components/graficos/paleta";
import { Indicador } from "@/components/ui/indicador";
import { cn } from "@/lib/cn";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Segmentado } from "@/components/ui/segmentado";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { crearCsv, descargarCsv, solesCsv } from "@/lib/csv";
import { useCanchas } from "@/modulos/complejo/canchas/api";
import { hoyEnLima, sumarDias } from "@/modulos/complejo/calendario/fechas";
import { useEmpresaActual } from "@/modulos/complejo/marca-del-complejo";
import { usePersonal } from "@/modulos/personal/api";
import { useIngresos, useOcupacion, useRankings } from "./api";

const TODOS = "todos";
const ORIGENES = Object.keys(ORIGENES_INGRESO) as OrigenIngreso[];
const formatoCorto = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" });
const formatoMes = new Intl.DateTimeFormat("es-PE", { month: "short", year: "2-digit", timeZone: "UTC" });
const formatoLargo = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fecha = (texto: string) => new Date(`${texto}T00:00:00Z`);
const etiquetaPeriodo = (inicio: string, agrupar: Agrupacion) => (agrupar === "mes" ? formatoMes.format(fecha(inicio)) : formatoCorto.format(fecha(inicio)));
const solesRedondos = (centimos: number) => `S/ ${Math.round(centimos / 100).toLocaleString("es-PE")}`;

function Filtros({ filtros, alCambiar }: { filtros: FiltrosReporte; alCambiar: (filtros: FiltrosReporte) => void }) {
  const canchas = useCanchas().data?.canchas ?? [];
  const { data: personal = [] } = usePersonal();
  const [rango, setRango] = useState({ desde: filtros.desde, hasta: filtros.hasta });
  const valido = esquemaFiltrosReporte.safeParse({ ...filtros, ...rango }).success && rango.desde <= rango.hasta;
  const dias = valido ? Math.round((fecha(rango.hasta).getTime() - fecha(rango.desde).getTime()) / 86_400_000) + 1 : 0;
  const error = !valido ? "Revisa las fechas: el inicio no puede pasar del fin." : dias > MAXIMO_DIAS_REPORTE ? `Elige un rango de ${MAXIMO_DIAS_REPORTE} días o menos.` : undefined;

  const cambiarRango = (cambio: Partial<typeof rango>) => {
    const nuevo = { ...rango, ...cambio };
    setRango(nuevo);
    const dentro = nuevo.desde <= nuevo.hasta && Math.round((fecha(nuevo.hasta).getTime() - fecha(nuevo.desde).getTime()) / 86_400_000) + 1 <= MAXIMO_DIAS_REPORTE;
    if (dentro && esquemaFiltrosReporte.safeParse({ ...filtros, ...nuevo }).success) alCambiar({ ...filtros, ...nuevo });
  };

  return (
    <Tarjeta className="print:hidden">
      <CuerpoTarjeta className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:items-end">
        <Campo etiqueta="Desde" type="date" value={rango.desde} max={rango.hasta} onChange={(evento) => cambiarRango({ desde: evento.target.value })} error={error} />
        <Campo etiqueta="Hasta" type="date" value={rango.hasta} min={rango.desde} onChange={(evento) => cambiarRango({ hasta: evento.target.value })} />
        <Segmentado
          etiqueta="Agrupar por"
          nombre="agrupar"
          opciones={(Object.keys(AGRUPACIONES) as Agrupacion[]).map((valor) => ({ valor, nombre: AGRUPACIONES[valor] }))}
          valor={filtros.agrupar}
          alCambiar={(agrupar) => alCambiar({ ...filtros, agrupar })}
        />
        <Selector
          etiqueta="Cancha"
          opciones={[{ valor: TODOS, nombre: "Todas" }, ...canchas.map((cancha) => ({ valor: cancha.id, nombre: cancha.nombre }))]}
          valor={filtros.canchaId ?? TODOS}
          alCambiar={(valor) => alCambiar({ ...filtros, canchaId: valor === TODOS ? undefined : valor })}
        />
        <Selector
          etiqueta="Medio de pago"
          opciones={[{ valor: TODOS, nombre: "Todos" }, ...(Object.keys(MEDIOS_REPORTE) as MedioReporte[]).map((valor) => ({ valor, nombre: MEDIOS_REPORTE[valor] }))]}
          valor={filtros.medio ?? TODOS}
          alCambiar={(valor) => alCambiar({ ...filtros, medio: valor === TODOS ? undefined : (valor as MedioReporte) })}
        />
        <Selector
          etiqueta="Cobrado por"
          opciones={[{ valor: TODOS, nombre: "Todo el personal" }, ...personal.map((persona) => ({ valor: persona.id, nombre: persona.nombre }))]}
          valor={filtros.usuarioId ?? TODOS}
          alCambiar={(valor) => alCambiar({ ...filtros, usuarioId: valor === TODOS ? undefined : valor })}
        />
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Los filtros activos en palabras, para la pantalla y para la hoja impresa. */
function useDescripcionFiltros(filtros: FiltrosReporte) {
  const canchas = useCanchas().data?.canchas ?? [];
  const { data: personal = [] } = usePersonal();
  return [
    filtros.canchaId && `Cancha: ${canchas.find(({ id }) => id === filtros.canchaId)?.nombre ?? "—"}`,
    filtros.medio && `Medio: ${MEDIOS_REPORTE[filtros.medio]}`,
    filtros.usuarioId && `Cobrado por: ${personal.find(({ id }) => id === filtros.usuarioId)?.nombre ?? "—"}`,
  ].filter((texto): texto is string => Boolean(texto));
}

function csvIngresos(reporte: ReporteIngresos, filtros: FiltrosReporte) {
  return crearCsv(
    [
      { titulo: AGRUPACIONES[filtros.agrupar], valor: (fila: ReporteIngresos["periodos"][number]) => fila.inicio },
      ...ORIGENES.map((origen) => ({ titulo: `${ORIGENES_INGRESO[origen]} (S/)`, valor: (fila: ReporteIngresos["periodos"][number]) => solesCsv(fila[origen]) })),
      { titulo: "Devoluciones (S/)", valor: (fila: ReporteIngresos["periodos"][number]) => solesCsv(fila.devoluciones) },
      { titulo: "Total (S/)", valor: (fila: ReporteIngresos["periodos"][number]) => solesCsv(fila.total) },
    ],
    [...reporte.periodos, { inicio: "Total", ...reporte.total }],
  );
}

/** Cada origen y cada medio con su color, igual en tarjetas, dona y dashboard. */
const ESTILO_ORIGEN: Record<OrigenIngreso, { color: Color; icono: typeof Car }> = {
  reservas: { color: "violeta", icono: CalendarCheck },
  tienda: { color: "cian", icono: ShoppingBag },
  eventos: { color: "ambar", icono: PartyPopper },
  cochera: { color: "azul", icono: Car },
};
const COLOR_MEDIO_REPORTE: Record<MedioReporte, Color> = { efectivo: "verde", yape: "violeta", plin: "cian", culqi: "azul" };

/** Un ranking con barras de color: se compara de un vistazo. */
function Ranking({ filas }: { filas: { id: string; nombre: string; detalle: string; monto: number }[] }) {
  const mayor = Math.max(1, ...filas.map(({ monto }) => monto));
  return (
    <ol className="space-y-3">
      {filas.map((fila, i) => (
        <li key={fila.id} className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">
              {i + 1}. {fila.nombre}
            </span>
            <span className="tabular-nums text-texto-suave">
              {fila.detalle} · <strong className="text-texto">{formatearSoles(fila.monto)}</strong>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fondo" aria-hidden="true">
            <div className={cn("h-full rounded-full", FONDO[colorNumero(i)])} style={{ width: `${(fila.monto / mayor) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Ingresos({ filtros }: { filtros: FiltrosReporte }) {
  const { data: reporte, isPending, isError } = useIngresos(filtros);
  if (isError) return <Aviso tono="error" titulo="No pudimos cargar los ingresos.">Vuelve a intentarlo.</Aviso>;
  if (isPending) return <Esqueleto className="h-80" />;
  const vacio = reporte.periodos.every(({ total }) => total === 0);

  return (
    <div className="space-y-5">
    <section aria-label="Ingresos por origen" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ORIGENES.map((origen) => {
        const { color, icono: Icono } = ESTILO_ORIGEN[origen];
        const parte = reporte.total.total > 0 ? Math.round((reporte.total[origen] / reporte.total.total) * 100) : 0;
        return (
          <Indicador key={origen} variante="destacado" color={color} icono={<Icono />} titulo={ORIGENES_INGRESO[origen]} valor={formatearSoles(reporte.total[origen])} detalle={`${parte} % del total`} />
        );
      })}
    </section>
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Ingresos"
        descripcion={`Total del rango: ${formatearSoles(reporte.total.total)}`}
        acciones={
          <Boton variante="secundario" tamano="sm" className="print:hidden" onClick={() => descargarCsv(`ingresos-${filtros.desde}-a-${filtros.hasta}`, csvIngresos(reporte, filtros))}>
            <Download />
            CSV
          </Boton>
        }
      />
      <CuerpoTarjeta className="space-y-5">
        {vacio ? (
          <EstadoVacio icono={BarChart3} titulo="Sin ingresos en este rango" descripcion="Prueba con otras fechas o quita algún filtro." />
        ) : (
          <>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
              <Barras
                titulo={`Ingresos por ${AGRUPACIONES[filtros.agrupar].toLowerCase()}`}
                barras={reporte.periodos.map((periodo) => ({ etiqueta: etiquetaPeriodo(periodo.inicio, filtros.agrupar), valor: Math.max(0, periodo.total), detalle: formatearSoles(periodo.total) }))}
                formatear={solesRedondos}
              />
              <Dona
                titulo="Ingresos por medio de pago"
                porciones={(Object.keys(MEDIOS_REPORTE) as MedioReporte[]).map((medio) => ({ nombre: MEDIOS_REPORTE[medio], valor: reporte.porMedio[medio], color: COLOR_MEDIO_REPORTE[medio] }))}
                formatear={formatearSoles}
                className="sm:flex-col"
              />
            </div>
            <Tabla etiqueta="Ingresos por periodo">
              <thead>
                <FilaTitulos>
                  <Titulo>{AGRUPACIONES[filtros.agrupar]}</Titulo>
                  {ORIGENES.map((origen) => (
                    <Titulo key={origen} className="text-right">
                      {ORIGENES_INGRESO[origen]}
                    </Titulo>
                  ))}
                  <Titulo className="text-right">Devoluciones</Titulo>
                  <Titulo className="text-right">Total</Titulo>
                </FilaTitulos>
              </thead>
              <tbody>
                {reporte.periodos.map((periodo) => (
                  <Fila key={periodo.inicio}>
                    <Celda>{filtros.agrupar === "mes" ? formatoMes.format(fecha(periodo.inicio)) : formatoLargo.format(fecha(periodo.inicio))}</Celda>
                    {ORIGENES.map((origen) => (
                      <Celda key={origen} className="text-right tabular-nums">
                        {formatearSoles(periodo[origen])}
                      </Celda>
                    ))}
                    <Celda className="text-right tabular-nums">{formatearSoles(periodo.devoluciones)}</Celda>
                    <Celda className="text-right font-semibold tabular-nums">{formatearSoles(periodo.total)}</Celda>
                  </Fila>
                ))}
                <Fila className="bg-superficie-suave font-semibold">
                  <Celda>Total</Celda>
                  {ORIGENES.map((origen) => (
                    <Celda key={origen} className="text-right tabular-nums">
                      {formatearSoles(reporte.total[origen])}
                    </Celda>
                  ))}
                  <Celda className="text-right tabular-nums">{formatearSoles(reporte.total.devoluciones)}</Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(reporte.total.total)}</Celda>
                </Fila>
              </tbody>
            </Tabla>
          </>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
    </div>
  );
}

function Ocupacion({ filtros }: { filtros: FiltrosReporte }) {
  const { data: ocupacion, isPending, isError } = useOcupacion(filtros);
  if (isError) return <Aviso tono="error" titulo="No pudimos cargar la ocupación.">Vuelve a intentarlo.</Aviso>;
  if (isPending) return <Esqueleto className="h-80" />;

  const descargar = () =>
    descargarCsv(
      `ocupacion-${filtros.desde}-a-${filtros.hasta}`,
      crearCsv(
        [
          { titulo: "Día (1 = lunes)", valor: (celda: (typeof ocupacion.celdas)[number]) => celda.diaSemana },
          { titulo: "Hora", valor: (celda: (typeof ocupacion.celdas)[number]) => `${String(celda.hora).padStart(2, "0")}:00` },
          { titulo: "Horas abiertas", valor: (celda: (typeof ocupacion.celdas)[number]) => celda.horasAbiertas },
          { titulo: "Horas reservadas", valor: (celda: (typeof ocupacion.celdas)[number]) => celda.horasReservadas },
          { titulo: "Ocupación (%)", valor: (celda: (typeof ocupacion.celdas)[number]) => celda.porcentaje },
        ],
        ocupacion.celdas,
      ),
    );

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Ocupación por día y hora"
        descripcion={`Ocupación del rango: ${ocupacion.porcentaje} %. Los números son el porcentaje de horas reservadas.`}
        acciones={
          <Boton variante="secundario" tamano="sm" className="print:hidden" onClick={descargar} disabled={ocupacion.celdas.length === 0}>
            <Download />
            CSV
          </Boton>
        }
      />
      <CuerpoTarjeta>
        {ocupacion.celdas.length === 0 ? <p className="text-sm text-texto-suave">No hay horas de atención en este rango.</p> : <MapaCalor celdas={ocupacion.celdas} />}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Rankings({ filtros }: { filtros: FiltrosReporte }) {
  const { data: rankings, isPending, isError } = useRankings(filtros);
  if (isError) return <Aviso tono="error" titulo="No pudimos cargar los rankings.">Vuelve a intentarlo.</Aviso>;
  if (isPending) return <Esqueleto className="h-64" />;

  const descargar = () =>
    descargarCsv(
      `rankings-${filtros.desde}-a-${filtros.hasta}`,
      crearCsv(
        [
          { titulo: "Tipo", valor: (fila: { tipo: string }) => fila.tipo },
          { titulo: "Nombre", valor: (fila: { nombre: string }) => fila.nombre },
          { titulo: "Cantidad", valor: (fila: { cantidad: number }) => fila.cantidad },
          { titulo: "Monto (S/)", valor: (fila: { monto: number }) => solesCsv(fila.monto) },
        ],
        [
          ...rankings.canchas.map(({ nombre, horas, monto }) => ({ tipo: "Cancha (horas)", nombre, cantidad: horas, monto })),
          ...rankings.productos.map(({ nombre, unidades, monto }) => ({ tipo: "Producto (unidades)", nombre, cantidad: unidades, monto })),
        ],
      ),
    );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Canchas más reservadas"
          acciones={
            <Boton variante="secundario" tamano="sm" className="print:hidden" onClick={descargar}>
              <Download />
              CSV
            </Boton>
          }
        />
        <CuerpoTarjeta className="py-3">
          {rankings.canchas.length === 0 ? (
            <p className="py-2 text-sm text-texto-suave">Sin reservas en este rango.</p>
          ) : (
            <Ranking filas={rankings.canchas.map((cancha) => ({ id: cancha.id, nombre: cancha.nombre, detalle: `${cancha.horas.toLocaleString("es-PE")} h`, monto: cancha.monto }))} />
          )}
        </CuerpoTarjeta>
      </Tarjeta>
      <Tarjeta>
        <EncabezadoTarjeta titulo="Productos más vendidos" />
        <CuerpoTarjeta className="py-3">
          {rankings.productos.length === 0 ? (
            <p className="py-2 text-sm text-texto-suave">Sin ventas en este rango.</p>
          ) : (
            <Ranking filas={rankings.productos.map((producto) => ({ id: producto.id, nombre: producto.nombre, detalle: `${producto.unidades} u.`, monto: producto.monto }))} />
          )}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}

/** Reportes del admin: ingresos, ocupación y rankings con filtros, CSV e impresión (RF-REP-02 a 04). */
export function PantallaReportes() {
  const hoy = hoyEnLima();
  const [filtros, setFiltros] = useState<FiltrosReporte>({ desde: sumarDias(hoy, -29), hasta: hoy, agrupar: "dia" });
  const { data: empresa } = useEmpresaActual();
  const activos = useDescripcionFiltros(filtros);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-texto-suave">Lo cobrado y lo reservado en el rango elegido, en hora de Lima.</p>
        <Boton variante="secundario" onClick={() => window.print()}>
          <Printer />
          Imprimir o guardar PDF
        </Boton>
      </div>
      <Filtros filtros={filtros} alCambiar={setFiltros} />
      <div className="zona-impresion space-y-5" data-formato="a4">
        <header className="hidden print:block">
          <h2 className="text-xl font-bold">{empresa?.nombre ?? "Reportes"}</h2>
          <p className="text-sm">
            Del {formatoLargo.format(fecha(filtros.desde))} al {formatoLargo.format(fecha(filtros.hasta))} · por {AGRUPACIONES[filtros.agrupar].toLowerCase()}
          </p>
        </header>
        {activos.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            <span className="text-texto-suave">Filtros activos:</span>
            {activos.map((texto) => (
              <Etiqueta key={texto} tono="info">
                {texto}
              </Etiqueta>
            ))}
          </p>
        )}
        <Ingresos filtros={filtros} />
        <Ocupacion filtros={filtros} />
        <Rankings filtros={filtros} />
      </div>
    </div>
  );
}
