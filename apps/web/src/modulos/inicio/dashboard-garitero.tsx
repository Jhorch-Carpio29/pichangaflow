"use client";

import Link from "next/link";
import { Bike, Car, CarFront, ClipboardList, DoorOpen, ScanLine, Timer, Users } from "lucide-react";
import { TIPOS_VEHICULO, type Agenda, type Cochera, type Puerta, type TipoVehiculo } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { Dona } from "@/components/graficos/dona";
import type { Color } from "@/components/graficos/paleta";
import { Bienvenida } from "@/components/panel/bienvenida";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Indicador } from "@/components/ui/indicador";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useCochera } from "@/modulos/cochera/api";
import { hoyEnLima } from "@/modulos/complejo/calendario/fechas";
import { usePuerta } from "@/modulos/puerta/api";
import { useAgenda } from "@/modulos/reservas/caja/api";
import { ACTIVAS, dia, FilaIcono, formatoDia, formatoHora, ProximasReservas, ReservasPorHora } from "./comun";

const UNA_HORA = 3_600_000;
const COLOR_VEHICULO: Record<TipoVehiculo, Color> = { auto: "azul", moto: "ambar", otro: "verde" };
const ICONO_VEHICULO = { auto: <CarFront />, moto: <Bike />, otro: <Car /> };

type DatosGaritero = { agenda: Agenda; cochera: Cochera | null; puerta: Puerta | null; ahora: Date };

/** El inicio del garitero: quién llega, quién juega, la cochera y el aforo del concierto. */
export function VistaGaritero({ agenda, cochera, puerta, ahora }: DatosGaritero) {
  const activas = agenda.reservas.filter((reserva) => ACTIVAS.has(reserva.estado));
  const llegan = activas.filter((reserva) => {
    const inicio = new Date(reserva.inicio).getTime();
    return inicio > ahora.getTime() && inicio <= ahora.getTime() + UNA_HORA;
  });
  const jugando = activas.filter((reserva) => new Date(reserva.inicio) <= ahora && new Date(reserva.fin) > ahora);
  const espacios = cochera?.configuracion.espacios ?? 0;
  const ocupacionCochera = espacios ? (cochera!.ocupados / espacios) * 100 : 0;
  const aforo = puerta?.aforo;
  const adentroConcierto = aforo?.total.usadas ?? 0;
  const tipos = Object.keys(TIPOS_VEHICULO) as TipoVehiculo[];

  return (
    <div className="space-y-5">
      <Bienvenida
        antetitulo={formatoDia.format(dia(agenda.fecha))}
        titulo="Hoy en puerta"
        descripcion="Recibe a los que llegan, controla la cochera y las entradas."
        accesos={[
          { href: "/panel/reservas-de-hoy", nombre: "Reservas de hoy", icono: ClipboardList },
          { href: "/panel/cochera", nombre: "Cochera", icono: Car },
          { href: "/panel/escaner", nombre: "Escáner", icono: ScanLine },
        ]}
        datos={[
          { nombre: "Reservas hoy", valor: activas.length },
          { nombre: "Jugando ahora", valor: jugando.length },
          { nombre: "Autos adentro", valor: cochera?.ocupados ?? 0 },
        ]}
      />

      <section aria-label="Indicadores de la puerta" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="Llegan en 1 hora" valor={llegan.length} detalle="Reservas que empiezan pronto" href="/panel/reservas-de-hoy" icono={<Timer />} color="azul" variante="destacado" />
        <Indicador titulo="Jugando ahora" valor={jugando.length} detalle={`de ${activas.length} reservas de hoy`} icono={<DoorOpen />} color="verde" variante="destacado" />
        <Indicador
          titulo="Cochera"
          valor={cochera?.configuracion.activa ? `${cochera.ocupados} / ${espacios}` : "Cerrada"}
          detalle={cochera?.configuracion.activa ? `${cochera.libres} espacios libres` : "No se usa la cochera"}
          href="/panel/cochera"
          icono={<Car />}
          color="cian"
          variante="destacado"
          grafico={cochera?.configuracion.activa ? <Anillo porcentaje={ocupacionCochera} color="blanco" etiqueta="Cochera ocupada" tamano={52} grosor={10} /> : undefined}
        />
        <Indicador
          titulo={puerta?.concierto ? "Aforo del concierto" : "Concierto"}
          valor={aforo ? `${adentroConcierto} / ${aforo.aforo}` : "No hay hoy"}
          detalle={puerta?.concierto ? "Personas que ya entraron" : puerta?.proximo ? `Próximo: ${puerta.proximo.primerDia}` : "Sin conciertos próximos"}
          href="/panel/escaner"
          icono={<Users />}
          color="violeta"
          variante="destacado"
          grafico={aforo && aforo.aforo > 0 ? <Anillo porcentaje={(adentroConcierto / aforo.aforo) * 100} color="blanco" etiqueta="Aforo usado" tamano={52} grosor={10} /> : undefined}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ProximasReservas reservas={agenda.reservas} ahora={ahora} titulo="Próximas llegadas" enlace={{ href: "/panel/reservas-de-hoy", texto: "Reservas de hoy" }} />
        </div>
        <Tarjeta>
          <EncabezadoTarjeta
            titulo="Vehículos adentro"
            acciones={
              <Link className="text-sm font-semibold text-marca hover:underline" href="/panel/cochera">
                Cochera
              </Link>
            }
          />
          <CuerpoTarjeta className="space-y-4">
            {!cochera?.configuracion.activa ? (
              <p className="py-6 text-center text-sm text-texto-suave">La cochera no está activa.</p>
            ) : (
              <>
                <Dona
                  titulo="Vehículos adentro por tipo"
                  porciones={tipos.map((tipo) => ({ nombre: TIPOS_VEHICULO[tipo], valor: cochera.adentro.filter((estadia) => estadia.tipo === tipo).length, color: COLOR_VEHICULO[tipo] }))}
                  formatear={(valor) => `${valor}`}
                  detalleCentro="Adentro"
                  className="sm:flex-col"
                />
                {cochera.adentro.length > 0 && (
                  <ul className="divide-y divide-borde/70 border-t border-borde pt-1">
                    {cochera.adentro.slice(0, 4).map((estadia) => (
                      <FilaIcono
                        key={estadia.id}
                        icono={ICONO_VEHICULO[estadia.tipo]}
                        color={COLOR_VEHICULO[estadia.tipo]}
                        titulo={<span className="font-mono tracking-wider">{estadia.placa}</span>}
                        detalle={estadia.reserva ?? "Sin reserva"}
                        fin={<span className="text-xs text-texto-suave tabular-nums">desde {formatoHora.format(new Date(estadia.ingreso))}</span>}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </CuerpoTarjeta>
        </Tarjeta>
      </div>

      <ReservasPorHora reservas={agenda.reservas} />
    </div>
  );
}

export function DashboardGaritero() {
  const agenda = useAgenda(hoyEnLima());
  const cochera = useCochera();
  const puerta = usePuerta();

  if (agenda.error) return <Aviso tono="error" titulo="No pudimos cargar tu inicio.">Revisa tu conexión y vuelve a intentarlo.</Aviso>;
  if (!agenda.data)
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando tu inicio">
        <Esqueleto className="h-44" />
        <Esqueleto className="h-32" />
      </div>
    );

  return <VistaGaritero agenda={agenda.data} cochera={cochera.data ?? null} puerta={puerta.data ?? null} ahora={new Date()} />;
}
