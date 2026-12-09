"use client";

import Link from "next/link";
import { Clock, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { DEPORTES, DIAS_SEMANA, esquemaComplejoPublico, formatearSoles, SERVICIOS, SUPERFICIES, type CanchaPublica, type ComplejoPublico } from "@pichangaflow/shared";
import { useQuery } from "@tanstack/react-query";
import { LogoEmpresa } from "@/components/marca/logo-empresa";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { pedirApi } from "@/lib/api";
import { useSesion } from "@/modulos/acceso/api";
import { BotonChatbot } from "@/modulos/chatbot/boton-chatbot";
import { useMisComplejos } from "@/modulos/cuenta/api";
import { BotonFavorito } from "@/modulos/cuenta/pantalla-historial";
import { SeccionDisponibilidad } from "@/modulos/reservas/disponibilidad/seccion-disponibilidad";
import { ConMarcaDelComplejo } from "./marca-del-complejo";
import { MapaUbicacion } from "./perfil/mapa-ubicacion";

export function useComplejoPublico() {
  return useQuery({ queryKey: ["complejo-publico"], queryFn: () => pedirApi("/api/publico/complejo", { esquema: esquemaComplejoPublico }), staleTime: 60_000 });
}

/** Página pública del complejo: cualquiera la ve sin cuenta (RF-RES-12). */
export function PaginaComplejo() {
  return <ConMarcaDelComplejo>{(empresa) => <PortadaDelComplejo id={empresa.id} nombre={empresa.nombre} logoUrl={empresa.logoUrl} />}</ConMarcaDelComplejo>;
}

/** El corazón solo aparece al cliente con sesión (RF-CLI-04). */
function FavoritoDelComplejo({ id, nombre }: { id: string; nombre: string }) {
  const { data: sesion } = useSesion();
  const esCliente = sesion?.rol === "cliente";
  const complejos = useMisComplejos(esCliente);
  if (!esCliente || !complejos.data) return null;
  const favorito = complejos.data.some((complejo) => complejo.id === id && complejo.favorito);
  return <BotonFavorito complejo={{ id, nombre, favorito }} claro />;
}

function Encabezado({ id, nombre, logoUrl }: { id: string; nombre: string; logoUrl: string | null }) {
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-marca text-white shadow-tarjeta">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <LogoEmpresa nombre={nombre} logoUrl={logoUrl} claro tamano="sm" />
          <span className="truncate font-titulo text-lg font-semibold">{nombre}</span>
        </Link>
        <nav aria-label="Cuenta" className="flex shrink-0 items-center gap-2">
          <FavoritoDelComplejo id={id} nombre={nombre} />
          <Link href="/ingresar" className="rounded-control px-3 py-2 text-sm font-medium text-white hover:bg-white/15">
            Ingresar
          </Link>
          <Link href="/registrarse" className="rounded-control bg-white px-3 py-2 text-sm font-semibold text-marca-fuerte hover:bg-white/90">
            Crear cuenta
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function enlaceComoLlegar({ latitud, longitud, direccion }: ComplejoPublico) {
  if (latitud !== null && longitud !== null) return `https://www.google.com/maps/dir/?api=1&destination=${latitud},${longitud}`;
  return direccion ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}` : null;
}

function Portada({ complejo }: { complejo: ComplejoPublico }) {
  const portada = complejo.fotos[0];
  const comoLlegar = enlaceComoLlegar(complejo);

  return (
    <section className="zona-oscura relative isolate overflow-hidden bg-marca text-white">
      {portada && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={portada.url} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      )}
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/75 via-black/45 to-black/20" aria-hidden="true" />

      <div className="mx-auto flex min-h-80 w-full max-w-6xl flex-col justify-end gap-4 px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="max-w-3xl font-titulo text-3xl leading-tight font-semibold sm:text-5xl">{complejo.nombre}</h1>
        {complejo.descripcion && <p className="max-w-2xl text-lg text-white/90">{complejo.descripcion}</p>}
        {complejo.direccion && (
          <p className="flex items-center gap-2 text-white/90">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            {complejo.direccion}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {complejo.whatsapp && (
            <Boton comoHijo variante="brillante">
              <a href={`https://wa.me/51${complejo.whatsapp}`} target="_blank" rel="noreferrer">
                <MessageCircle />
                Escribir por WhatsApp
              </a>
            </Boton>
          )}
          {comoLlegar && (
            <Boton comoHijo variante="secundario" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
              <a href={comoLlegar} target="_blank" rel="noreferrer">
                <Navigation />
                Cómo llegar
              </a>
            </Boton>
          )}
        </div>
      </div>
    </section>
  );
}

function TarjetaCanchaPublica({ cancha }: { cancha: CanchaPublica }) {
  const foto = cancha.fotos[0];

  return (
    <Tarjeta className="flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[5/2] bg-marca-suave">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto.url} alt={`Foto de ${cancha.nombre}`} loading="lazy" className="size-full object-cover" />
        ) : (
          <svg viewBox="0 0 200 80" className="size-full" aria-hidden="true">
            <rect x="55" y="12" width="90" height="56" rx="4" fill="var(--marca)" opacity="0.9" />
            <g fill="none" stroke="white" strokeOpacity="0.7" strokeWidth="1.4">
              <rect x="60" y="17" width="80" height="46" rx="2" />
              <line x1="100" y1="17" x2="100" y2="63" />
              <circle cx="100" cy="40" r="7" />
            </g>
          </svg>
        )}
        {cancha.estado === "mantenimiento" && (
          <Etiqueta tono="aviso" className="absolute top-2 left-2 shadow-tarjeta">
            En mantenimiento
          </Etiqueta>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-base font-semibold text-texto">{cancha.nombre}</h3>
        <p className="text-sm text-texto-suave">
          {[DEPORTES[cancha.deporte], SUPERFICIES[cancha.superficie], cancha.techada ? "Techada" : "Al aire libre", `${cancha.capacidad} jugadores`].join(" · ")}
        </p>
        <p className="mt-auto pt-2 text-sm text-texto">
          {cancha.precioDesde === null ? (
            <span className="text-texto-suave">Precio por confirmar</span>
          ) : (
            <>
              Desde <span className="font-titulo text-lg font-semibold text-marca-fuerte">{formatearSoles(cancha.precioDesde)}</span> el turno
            </>
          )}
        </p>
      </div>
    </Tarjeta>
  );
}

function HorarioDeAtencion({ complejo }: { complejo: ComplejoPublico }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Horario" descripcion={complejo.horarioAtencion ?? `Turnos de ${complejo.horario.duracionTurno} minutos.`} />
      <CuerpoTarjeta>
        <ul className="divide-y divide-borde text-sm">
          {complejo.horario.dias.map((dia) => (
            <li key={dia.dia} className="flex justify-between gap-4 py-2">
              <span className="font-medium text-texto">{DIAS_SEMANA[dia.dia as keyof typeof DIAS_SEMANA]}</span>
              <span className="text-texto-suave tabular-nums">{dia.abre ? `${dia.apertura} – ${dia.cierre}` : "Cerrado"}</span>
            </li>
          ))}
        </ul>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function Contacto({ complejo }: { complejo: ComplejoPublico }) {
  const comoLlegar = enlaceComoLlegar(complejo);
  const punto = complejo.latitud !== null && complejo.longitud !== null ? { latitud: complejo.latitud, longitud: complejo.longitud } : null;

  return (
    <Tarjeta className="overflow-hidden">
      <EncabezadoTarjeta titulo="Ubicación y contacto" descripcion={complejo.direccion ?? "Escríbenos para darte la dirección."} />
      {punto && <MapaUbicacion punto={punto} etiqueta={`Mapa de la ubicación de ${complejo.nombre}`} className="relative z-0 h-56 w-full border-b border-borde" />}
      <CuerpoTarjeta className="flex flex-wrap gap-2">
        {comoLlegar && (
          <Boton comoHijo variante="secundario" tamano="sm">
            <a href={comoLlegar} target="_blank" rel="noreferrer">
              <Navigation />
              Cómo llegar
            </a>
          </Boton>
        )}
        {complejo.telefono && (
          <Boton comoHijo variante="secundario" tamano="sm">
            <a href={`tel:${complejo.telefono.replaceAll(" ", "")}`}>
              <Phone />
              {complejo.telefono}
            </a>
          </Boton>
        )}
        {complejo.whatsapp && (
          <Boton comoHijo variante="secundario" tamano="sm">
            <a href={`https://wa.me/51${complejo.whatsapp}`} target="_blank" rel="noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
          </Boton>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function PortadaDelComplejo({ id, nombre, logoUrl }: { id: string; nombre: string; logoUrl: string | null }) {
  const { data: complejo, error } = useComplejoPublico();

  return (
    <div className="flex min-h-dvh flex-col">
      <Encabezado id={id} nombre={nombre} logoUrl={logoUrl} />

      {error && (
        <main className="mx-auto w-full max-w-6xl p-4 sm:p-6">
          <Aviso tono="error" titulo={error.message} />
        </main>
      )}

      {!complejo && !error && (
        <main className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6" aria-busy="true">
          <Esqueleto className="h-72" />
          <Esqueleto className="h-48" />
        </main>
      )}

      {complejo && (
        <>
          <Portada complejo={complejo} />
          <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-10 sm:px-6">
            {complejo.servicios.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Servicios">
                {complejo.servicios.map((servicio) => (
                  <li key={servicio} className="rounded-full border border-borde bg-superficie px-3 py-1 text-sm font-medium text-texto shadow-tarjeta">
                    {SERVICIOS[servicio]}
                  </li>
                ))}
              </ul>
            )}

            {complejo.canchas.length > 0 && (
              <>
                {/* Disponibilidad y mapa en vivo, sin cuenta (RF-RES-12). */}
                <SeccionDisponibilidad canchas={complejo.canchas} />

                <section aria-labelledby="titulo-canchas" className="space-y-4">
                  <h2 id="titulo-canchas" className="font-titulo text-2xl font-semibold text-texto">
                    Nuestras canchas
                  </h2>
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {complejo.canchas.map((cancha) => (
                      <li key={cancha.id}>
                        <TarjetaCanchaPublica cancha={cancha} />
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}

            {complejo.fotos.length > 1 && (
              <section aria-labelledby="titulo-fotos" className="space-y-4">
                <h2 id="titulo-fotos" className="font-titulo text-2xl font-semibold text-texto">
                  Fotos
                </h2>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {complejo.fotos.map((foto, indice) => (
                    <li key={foto.id} className="overflow-hidden rounded-control border border-borde">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={foto.url} alt={`Foto ${indice + 1} de ${complejo.nombre}`} loading="lazy" className="aspect-video w-full object-cover" />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-2">
              <Contacto complejo={complejo} />
              <HorarioDeAtencion complejo={complejo} />
            </div>
          </main>

          <footer className="border-t border-borde py-6 text-center text-sm text-texto-suave">
            <p className="flex items-center justify-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" />
              {complejo.nombre} · Con tecnología de PichangaFlow
            </p>
          </footer>

          {/* Asistente virtual (RF-IA-01): sube en el celular para no tapar la barra de "Separar". */}
          <BotonChatbot className="max-sm:bottom-24" />
        </>
      )}
    </div>
  );
}
