"use client";

import { useState } from "react";
import { Heart, History } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type ComplejoCliente, type EstadoReserva } from "@pichangaflow/shared";
import { FONDO, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Avatar, colorDeNombre } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useFavorito, useHistorial, useMisComplejos } from "./api";

const TONO: Record<EstadoReserva, "exito" | "aviso" | "info" | "neutro" | "error"> = {
  pagada: "exito",
  separada: "aviso",
  por_verificar: "info",
  vencida: "neutro",
  cancelada: "error",
  no_se_presento: "neutro",
};
const MEDIO = { yape: "Yape", plin: "Plin", efectivo: "Efectivo", culqi: "Tarjeta" } as const;
const COLOR_MEDIO: Record<keyof typeof MEDIO, Color> = { yape: "violeta", plin: "cian", efectivo: "verde", culqi: "azul" };
const fecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Lima" });
const hora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const ANIO_ACTUAL = new Date().getFullYear();
const TODOS = "todos";

/** La página de otro complejo: mismo dominio, otro subdominio. */
function direccionDe(subdominio: string): string {
  if (typeof window === "undefined") return "/";
  const { protocol, host } = window.location;
  const base = host.includes(".") ? host.slice(host.indexOf(".") + 1) : host;
  return `${protocol}//${subdominio}.${base}`;
}

/** El corazón de un complejo: favorito sí o no (RF-CLI-04). */
export function BotonFavorito({ complejo, claro = false }: { complejo: Pick<ComplejoCliente, "id" | "nombre" | "favorito">; claro?: boolean }) {
  const favorito = useFavorito();
  const marcado = favorito.isPending ? !complejo.favorito : complejo.favorito;
  return (
    <Boton
      variante="fantasma"
      tamano="icono"
      className={cn(claro && "text-white hover:bg-white/15 hover:text-white")}
      aria-pressed={marcado}
      aria-label={marcado ? `Quitar ${complejo.nombre} de favoritos` : `Marcar ${complejo.nombre} como favorito`}
      title={marcado ? "Quitar de favoritos" : "Marcar como favorito"}
      onClick={() => favorito.mutate({ empresaId: complejo.id, favorito: !complejo.favorito })}
    >
      <Heart className={cn(marcado && (claro ? "fill-white" : "fill-error text-error"))} />
    </Boton>
  );
}

function MisComplejos({ complejos }: { complejos: ComplejoCliente[] }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Mis complejos" descripcion="Tus favoritos salen primero." />
      <CuerpoTarjeta>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {complejos.map((complejo) => (
            <li key={complejo.id} className="flex items-center gap-3 rounded-xl border border-borde/70 p-3 transition-shadow hover:shadow-tarjeta">
              {complejo.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={complejo.logoUrl} alt="" className="size-10 rounded-md object-cover" />
              ) : (
                <Avatar nombre={complejo.nombre} className="size-10 rounded-xl" />
              )}
              <div className="min-w-0 flex-1">
                {complejo.disponible ? (
                  <a href={direccionDe(complejo.subdominio)} className="block truncate text-sm font-medium text-texto hover:text-marca-fuerte hover:underline">
                    {complejo.nombre}
                  </a>
                ) : (
                  <p className="truncate text-sm font-medium text-texto">{complejo.nombre}</p>
                )}
                <p className="text-xs text-texto-suave">{complejo.disponible ? "Disponible" : "No disponible por ahora"}</p>
              </div>
              {complejo.disponible && <BotonFavorito complejo={complejo} />}
            </li>
          ))}
        </ul>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** "Historial" (RF-CLI-02): las reservas de todos los complejos, de la más nueva a la más vieja. */
export function PantallaHistorial() {
  const complejos = useMisComplejos();
  const [empresaId, setEmpresaId] = useState(TODOS);
  const [anio, setAnio] = useState(TODOS);
  const historial = useHistorial({ empresaId: empresaId === TODOS ? undefined : empresaId, anio: anio === TODOS ? undefined : Number(anio) });
  const paginas = historial.data?.pages ?? [];
  const filas = paginas.flatMap((pagina) => pagina.filas);
  const faltan = [...new Set(paginas.flatMap((pagina) => pagina.faltan))];

  if (complejos.error) return <Aviso tono="error" titulo={complejos.error.message} />;
  if (!complejos.data) return <Esqueleto className="h-96" />;
  if (complejos.data.length === 0) {
    return (
      <Tarjeta>
        <EstadoVacio icono={History} titulo="Aún no tienes reservas" descripcion="Cuando reserves en un complejo, aparecerá aquí con todas tus reservas." />
      </Tarjeta>
    );
  }

  return (
    <div className="space-y-5">
      <MisComplejos complejos={complejos.data} />
      <Tarjeta>
        <EncabezadoTarjeta titulo="Mis reservas" descripcion="De todos tus complejos." />
        <CuerpoTarjeta className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
            <Selector etiqueta="Complejo" valor={empresaId} alCambiar={setEmpresaId} opciones={[{ valor: TODOS, nombre: "Todos" }, ...complejos.data.map(({ id, nombre }) => ({ valor: id, nombre }))]} />
            <Selector
              etiqueta="Año"
              valor={anio}
              alCambiar={setAnio}
              opciones={[{ valor: TODOS, nombre: "Todos" }, ...[0, 1, 2].map((atras) => ({ valor: String(ANIO_ACTUAL - atras), nombre: String(ANIO_ACTUAL - atras) }))]}
            />
          </div>
          {faltan.length > 0 && <Aviso tono="aviso" titulo={`No pudimos leer ${faltan.join(", ")}. Vuelve a intentarlo en un momento.`} />}
          {historial.error ? (
            <Aviso tono="error" titulo={historial.error.message} />
          ) : historial.isPending ? (
            <Esqueleto className="h-64" />
          ) : filas.length === 0 ? (
            <EstadoVacio icono={History} titulo="Sin reservas" descripcion="No hay reservas con estos filtros." />
          ) : (
            <Tabla etiqueta="Historial de reservas">
              <thead>
                <FilaTitulos>
                  <Titulo>Fecha</Titulo>
                  <Titulo>Complejo</Titulo>
                  <Titulo>Cancha</Titulo>
                  <Titulo className="text-right">Monto</Titulo>
                  <Titulo>Pago</Titulo>
                  <Titulo>Estado</Titulo>
                </FilaTitulos>
              </thead>
              <tbody>
                {filas.map((fila) => (
                  <Fila key={`${fila.empresa.id}-${fila.id}`}>
                    <Celda className="whitespace-nowrap">
                      {fecha.format(new Date(fila.inicio))}
                      <span className="block text-xs text-texto-suave">
                        {hora.format(new Date(fila.inicio))} – {hora.format(new Date(fila.fin))}
                      </span>
                    </Celda>
                    <Celda>
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2.5 shrink-0 rounded-full", FONDO[colorDeNombre(fila.empresa.nombre)])} aria-hidden="true" />
                        {fila.empresa.nombre}
                      </span>
                    </Celda>
                    <Celda>{fila.cancha}</Celda>
                    <Celda className="text-right tabular-nums">{formatearSoles(fila.monto)}</Celda>
                    <Celda>{fila.medio ? <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold", PASTILLA[COLOR_MEDIO[fila.medio]])}>{MEDIO[fila.medio]}</span> : "—"}</Celda>
                    <Celda>
                      <Etiqueta tono={TONO[fila.estado]}>{ESTADOS_RESERVA[fila.estado]}</Etiqueta>
                    </Celda>
                  </Fila>
                ))}
              </tbody>
            </Tabla>
          )}
          {historial.hasNextPage && (
            <div className="flex justify-center">
              <Boton variante="secundario" cargando={historial.isFetchingNextPage} onClick={() => void historial.fetchNextPage()}>
                Ver más
              </Boton>
            </div>
          )}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}
