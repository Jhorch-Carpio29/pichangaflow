"use client";

import Link from "next/link";
import { BadgeCheck, CalendarCheck, CalendarPlus, Landmark, PackageX, ShoppingCart, Wallet } from "lucide-react";
import { formatearSoles, type Agenda, type PagosPorVerificar, type Producto, type TurnoCaja, type Venta } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { Dona } from "@/components/graficos/dona";
import { Bienvenida } from "@/components/panel/bienvenida";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Indicador } from "@/components/ui/indicador";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useTurnoActual, useVentasDelTurno } from "@/modulos/caja/api";
import { hoyEnLima } from "@/modulos/complejo/calendario/fechas";
import { useAgenda, usePagosPorVerificar } from "@/modulos/reservas/caja/api";
import { useProductos } from "@/modulos/tienda/api";
import { ACTIVAS, dia, FilaIcono, formatoDia, formatoHora, ProximasReservas, ReservasPorHora } from "./comun";

type DatosCajero = {
  agenda: Agenda;
  turno: TurnoCaja | null;
  pagos: PagosPorVerificar;
  productos: readonly Producto[];
  ventas: readonly Venta[];
  ahora: Date;
};

/** El inicio del cajero: su caja, lo que espera verificación y lo que viene en las canchas. */
export function VistaCajero({ agenda, turno, pagos, productos, ventas, ahora }: DatosCajero) {
  const activas = agenda.reservas.filter((reserva) => ACTIVAS.has(reserva.estado));
  const pagadas = activas.filter((reserva) => reserva.estado === "pagada").length;
  const enCaja = turno ? turno.esperado.efectivo + turno.esperado.yape + turno.esperado.plin : 0;
  const stockBajo = productos.filter((producto) => producto.stockBajo || producto.stock === 0);
  const cobradas = ventas.filter((venta) => venta.estado === "cobrada");
  const atrasados = pagos.pagos.filter((pago) => pago.atrasado).length;

  return (
    <div className="space-y-5">
      <Bienvenida
        antetitulo={formatoDia.format(dia(agenda.fecha))}
        titulo={turno ? "Tu turno está abierto" : "Abre tu turno para cobrar"}
        descripcion={turno ? `Desde las ${formatoHora.format(new Date(turno.abiertoEn))} con ${formatearSoles(turno.inicial)} de inicio.` : "Sin turno abierto no puedes cobrar reservas ni vender en la tienda."}
        accesos={[
          { href: "/panel/reservas/nueva", nombre: "Nueva reserva", icono: CalendarPlus },
          { href: "/panel/tienda", nombre: "Tienda", icono: ShoppingCart },
          { href: "/panel/turno", nombre: turno ? "Mi turno" : "Abrir turno", icono: Landmark },
        ]}
        datos={[
          { nombre: "Reservas hoy", valor: activas.length },
          { nombre: "Ventas del turno", valor: cobradas.length },
          { nombre: "Movimientos", valor: turno?.movimientos ?? 0 },
        ]}
      />

      <section aria-label="Indicadores del turno" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="En caja" valor={turno ? formatearSoles(enCaja) : "Sin turno"} detalle={turno ? "Efectivo, Yape y Plin" : "Abre tu turno"} href="/panel/turno" icono={<Wallet />} color="verde" variante="destacado" />
        <Indicador
          titulo="Pagos por verificar"
          valor={pagos.pagos.length}
          detalle={atrasados > 0 ? `${atrasados} esperan más de ${pagos.avisoMin} min` : "Revisar capturas"}
          href="/panel/pagos"
          icono={<BadgeCheck />}
          color="ambar"
          variante="destacado"
        />
        <Indicador
          titulo="Reservas de hoy"
          valor={activas.length}
          detalle={`${pagadas} pagadas`}
          href="/panel/agenda"
          icono={<CalendarCheck />}
          color="violeta"
          variante="destacado"
          grafico={<Anillo porcentaje={activas.length ? (pagadas / activas.length) * 100 : 0} color="blanco" etiqueta="Reservas de hoy ya pagadas" tamano={52} grosor={10} />}
        />
        <Indicador titulo="Stock bajo" valor={stockBajo.length} detalle="Productos por reponer" href="/panel/tienda" icono={<PackageX />} color="coral" variante="destacado" />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ProximasReservas reservas={agenda.reservas} ahora={ahora} enlace={{ href: "/panel/agenda", texto: "Agenda" }} />
        </div>
        <Tarjeta>
          <EncabezadoTarjeta titulo="Tu caja por medio" descripcion="Lo que debería haber al cerrar." />
          <CuerpoTarjeta>
            {turno ? (
              <Dona
                titulo="Caja del turno por medio de pago"
                porciones={[
                  { nombre: "Efectivo", valor: turno.esperado.efectivo, color: "verde" },
                  { nombre: "Yape", valor: turno.esperado.yape, color: "violeta" },
                  { nombre: "Plin", valor: turno.esperado.plin, color: "cian" },
                ]}
                formatear={formatearSoles}
                detalleCentro="En caja"
                className="sm:flex-col"
              />
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <p className="text-sm text-texto-suave">Aún no abriste tu turno de caja.</p>
                <Boton comoHijo>
                  <Link href="/panel/turno">Abrir turno</Link>
                </Boton>
              </div>
            )}
          </CuerpoTarjeta>
        </Tarjeta>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ReservasPorHora reservas={agenda.reservas} />
        </div>
        <Tarjeta>
          <EncabezadoTarjeta
            titulo="Esperan verificación"
            acciones={
              <Link className="text-sm font-semibold text-marca hover:underline" href="/panel/pagos">
                Verificar
              </Link>
            }
          />
          <CuerpoTarjeta className="py-3">
            {pagos.pagos.length === 0 ? (
              <p className="py-3 text-sm text-texto-suave">No hay capturas por revisar.</p>
            ) : (
              <ul className="divide-y divide-borde/70">
                {pagos.pagos.slice(0, 5).map((pago) => (
                  <FilaIcono
                    key={pago.reserva.id}
                    icono={<BadgeCheck />}
                    color={pago.atrasado ? "coral" : "ambar"}
                    titulo={pago.reserva.cliente?.nombre ?? "Cliente"}
                    detalle={`${pago.reserva.canchaNombre} · ${formatoHora.format(new Date(pago.reserva.inicio))} · ${formatearSoles(pago.reserva.monto)}`}
                    fin={<Etiqueta tono={pago.atrasado ? "error" : "aviso"}>{pago.minutos} min</Etiqueta>}
                  />
                ))}
              </ul>
            )}
          </CuerpoTarjeta>
        </Tarjeta>
      </div>
    </div>
  );
}

/** Pide los datos del cajero; cada parte que falle no tumba a las demás. */
export function DashboardCajero() {
  const fecha = hoyEnLima();
  const agenda = useAgenda(fecha);
  const turno = useTurnoActual();
  const pagos = usePagosPorVerificar();
  const productos = useProductos();
  const ventas = useVentasDelTurno(turno.data?.id ?? null);

  if (agenda.error || pagos.error) return <Aviso tono="error" titulo="No pudimos cargar tu inicio.">Revisa tu conexión y vuelve a intentarlo.</Aviso>;
  if (!agenda.data || !pagos.data || turno.isPending)
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando tu inicio">
        <Esqueleto className="h-44" />
        <Esqueleto className="h-32" />
      </div>
    );

  return <VistaCajero agenda={agenda.data} turno={turno.data ?? null} pagos={pagos.data} productos={productos.data ?? []} ventas={ventas.data ?? []} ahora={new Date()} />;
}
