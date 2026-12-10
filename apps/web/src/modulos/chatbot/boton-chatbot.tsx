"use client";

import { LIMITES_CHATBOT, type MensajeChat, type RolChat } from "@pichangaflow/shared";
import { CalendarCheck, MessageCircle, RotateCcw, Send, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Boton } from "@/components/ui/boton";
import { cn } from "@/lib/cn";
import { ErrorChat, preguntar, useInicioChat, type RutaChat } from "./api";

const CLAVE_CONVERSACION = "pf-chatbot";
/** Evento que escucha la disponibilidad de la página para cambiar de día sin recargar. */
const EVENTO_ELEGIR_FECHA = "pf:elegir-fecha";
const ENLACE_INTERNO = /^\/\?fecha=(\d{4}-\d{2}-\d{2})$/;

/** Robot del botón: flota, parpadea y su antena brilla (quieto con "menos movimiento"). */
function Robot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <line x1="24" y1="5" x2="24" y2="11" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <circle className="robot-antena" cx="24" cy="5" r="3" fill="var(--color-marca-brillo, #2ee89f)" />
      <rect x="9" y="11" width="30" height="24" rx="9" fill="currentColor" />
      <rect x="4" y="19" width="5" height="9" rx="2.5" fill="currentColor" />
      <rect x="39" y="19" width="5" height="9" rx="2.5" fill="currentColor" />
      <rect x="13" y="16" width="22" height="13" rx="6.5" fill="var(--color-menu, #0b1f1a)" />
      <g className="robot-ojos" fill="var(--color-marca-brillo, #2ee89f)">
        <circle cx="19" cy="22.5" r="2.6" />
        <circle cx="29" cy="22.5" r="2.6" />
      </g>
      <path d="M16 39c2.5 3 13.5 3 16 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Lleva a la disponibilidad de ese día; en la página del complejo, sin recargar. */
function irAFecha(evento: React.MouseEvent<HTMLAnchorElement>, fecha: string) {
  if (window.location.pathname !== "/") return;
  evento.preventDefault();
  window.history.replaceState(null, "", `/?fecha=${fecha}`);
  window.dispatchEvent(new CustomEvent(EVENTO_ELEGIR_FECHA, { detail: fecha }));
  document.getElementById("disponibilidad")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Markdown mínimo: **negrita**, saltos de línea y solo enlaces internos para reservar (research.md, punto 6). */
function TextoAsistente({ texto }: { texto: string }) {
  const partes: ReactNode[] = [];
  const patron = /\[([^\]]{1,80})\]\(([^)\s]{1,200})\)|\*\*([^*]{1,200})\*\*/g;
  let desde = 0;
  for (const coincidencia of texto.matchAll(patron)) {
    const indice = coincidencia.index ?? 0;
    partes.push(texto.slice(desde, indice));
    const [, etiqueta, destino, negrita] = coincidencia;
    const fecha = destino ? ENLACE_INTERNO.exec(destino)?.[1] : undefined;
    if (negrita) partes.push(<strong key={indice}>{negrita}</strong>);
    else if (fecha)
      partes.push(
        <a
          key={indice}
          href={`/?fecha=${fecha}`}
          onClick={(evento) => irAFecha(evento, fecha)}
          className="my-1 inline-flex items-center gap-1.5 rounded-control bg-marca px-3 py-1.5 text-xs font-semibold text-white no-underline hover:bg-marca-fuerte"
        >
          <CalendarCheck className="size-3.5" aria-hidden="true" />
          {etiqueta}
        </a>,
      );
    else partes.push(etiqueta);
    desde = indice + coincidencia[0].length;
  }
  partes.push(texto.slice(desde));
  return <p className="whitespace-pre-line">{partes}</p>;
}

/** Qué ofrece el asistente según el rol del panel. */
function saludoDe(rol: RolChat | undefined): string {
  if (rol === "admin_global") return "te ayudo a usar tu panel y con las cifras de la plataforma. Solo leo, no cambio nada.";
  if (rol === "admin_empresa" || rol === "cajero" || rol === "garitero") {
    return "te ayudo a usar tu panel y con los datos de hoy. Solo leo, no cambio nada.";
  }
  return "te ayudo con horarios, precios, disponibilidad y políticas. Confirma lo importante con el complejo.";
}

function Burbuja({ rol, children }: { rol: MensajeChat["rol"]; children: ReactNode }) {
  return (
    <li className={cn("flex", rol === "usuario" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
          rol === "usuario" ? "rounded-br-md bg-marca text-white" : "rounded-bl-md bg-superficie-suave text-texto",
        )}
      >
        <span className="sr-only">{rol === "usuario" ? "Tú: " : "Asistente: "}</span>
        {children}
      </div>
    </li>
  );
}

/** Solo se monta en el navegador (tras cargar la sesión o el complejo), por eso puede leer `sessionStorage`. */
function leerConversacion(): MensajeChat[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_CONVERSACION) ?? "[]") as MensajeChat[];
  } catch {
    return [];
  }
}

/**
 * Asistente virtual del complejo (RF-IA-01 a 04): botón flotante con un robot abajo a la derecha.
 * La conversación vive solo en esta pestaña; al servidor van los últimos 10 mensajes.
 */
export function BotonChatbot({ className, ruta = "/api/chatbot" }: { className?: string; ruta?: RutaChat }) {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeChat[]>(leerConversacion);
  const [escribiendo, setEscribiendo] = useState<string | null>(null);
  const [error, setError] = useState<ErrorChat | null>(null);
  const [pregunta, setPregunta] = useState("");
  const inicio = useInicioChat(abierto, ruta);
  const idPanel = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const final = useRef<HTMLLIElement>(null);
  const ocupado = escribiendo !== null;

  useEffect(() => {
    sessionStorage.setItem(CLAVE_CONVERSACION, JSON.stringify(mensajes));
  }, [mensajes]);
  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);
  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [mensajes, escribiendo, error]);

  const cerrar = () => {
    setAbierto(false);
    boton.current?.focus();
  };

  async function enviar(conversacion: MensajeChat[]) {
    setError(null);
    setEscribiendo("");
    try {
      const respuesta = await preguntar(conversacion.slice(-LIMITES_CHATBOT.historia), setEscribiendo, ruta);
      setMensajes([...conversacion, { rol: "asistente", texto: respuesta }]);
    } catch (falla) {
      setError(falla instanceof ErrorChat ? falla : new ErrorChat("El asistente no pudo responder.", false));
    } finally {
      setEscribiendo(null);
      void inicio.refetch();
    }
  }

  function alEnviar(evento?: FormEvent, texto = pregunta) {
    evento?.preventDefault();
    const limpia = texto.trim().slice(0, LIMITES_CHATBOT.caracteres);
    if (!limpia || ocupado) return;
    const conversacion: MensajeChat[] = [...mensajes, { rol: "usuario", texto: limpia }];
    setMensajes(conversacion);
    setPregunta("");
    void enviar(conversacion);
  }

  const datos = inicio.data;
  const whatsapp = datos?.whatsapp ? `https://wa.me/51${datos.whatsapp}` : null;

  return (
    <div className={cn("fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6", className)}>
      {abierto && (
        <section
          id={idPanel}
          role="dialog"
          aria-label={datos ? `Asistente virtual de ${datos.nombre}` : "Asistente virtual"}
          onKeyDown={(evento) => evento.key === "Escape" && cerrar()}
          className="flex h-[min(36rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-elevada"
        >
          <header className="flex items-center gap-3 bg-marca px-4 py-3 text-white">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15">
              <Robot className="size-7 text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-titulo text-base font-semibold">{datos ? `Asistente de ${datos.nombre}` : "Asistente virtual"}</h2>
              <p className="text-xs text-white">Inteligencia artificial · puede equivocarse</p>
            </div>
            <button type="button" onClick={cerrar} aria-label="Cerrar el asistente" className="grid size-9 place-items-center rounded-control hover:bg-white/15">
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>

          <div role="log" aria-live="polite" aria-label="Conversación" className="flex-1 overflow-y-auto px-4 py-4">
          <ol className="space-y-3">
            <Burbuja rol="asistente">
              <p>
                ¡Hola! Soy el asistente virtual{datos ? ` de ${datos.nombre}` : ""}. Soy una inteligencia artificial: {saludoDe(datos?.rol)}
              </p>
            </Burbuja>

            {mensajes.length === 0 && datos && (
              <li>
                <p className="mb-2 text-xs font-medium text-texto-suave">Puedes preguntar, por ejemplo:</p>
                <div className="flex flex-col items-start gap-2">
                  {datos.ejemplos.map((ejemplo) => (
                    <button
                      key={ejemplo}
                      type="button"
                      onClick={() => alEnviar(undefined, ejemplo)}
                      className="rounded-full border border-marca/40 bg-marca-suave px-3 py-1.5 text-left text-sm text-marca-fuerte hover:bg-marca hover:text-white"
                    >
                      {ejemplo}
                    </button>
                  ))}
                </div>
              </li>
            )}

            {mensajes.map((mensaje, indice) => (
              <Burbuja key={indice} rol={mensaje.rol}>
                {mensaje.rol === "asistente" ? <TextoAsistente texto={mensaje.texto} /> : <p className="whitespace-pre-line">{mensaje.texto}</p>}
              </Burbuja>
            ))}

            {ocupado && (
              <Burbuja rol="asistente">
                {escribiendo ? (
                  <TextoAsistente texto={escribiendo} />
                ) : (
                  <span className="flex items-center gap-1 py-1" aria-label="Escribiendo">
                    {[0, 1, 2].map((punto) => (
                      <span key={punto} className="robot-antena size-1.5 rounded-full bg-texto-suave" style={{ animationDelay: `${punto * 0.2}s` }} />
                    ))}
                  </span>
                )}
              </Burbuja>
            )}

            {error && (
              <li role="alert" className="rounded-control border border-error/30 bg-error/5 p-3 text-sm text-texto">
                <p>{error.message}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {whatsapp && (
                    <Boton comoHijo tamano="sm" variante="secundario">
                      <a href={whatsapp} target="_blank" rel="noreferrer">
                        <MessageCircle />
                        WhatsApp
                      </a>
                    </Boton>
                  )}
                  {!whatsapp && datos?.telefono && (
                    <Boton comoHijo tamano="sm" variante="secundario">
                      <a href={`tel:${datos.telefono}`}>Llamar al {datos.telefono}</a>
                    </Boton>
                  )}
                  {!error.limite && (
                    <Boton tamano="sm" variante="fantasma" onClick={() => void enviar(mensajes)}>
                      <RotateCcw />
                      Reintentar
                    </Boton>
                  )}
                </div>
              </li>
            )}
            <li ref={final} aria-hidden="true" />
          </ol>
          </div>

          <form onSubmit={alEnviar} className="border-t border-borde p-3">
            <div className="flex items-end gap-2">
              <label htmlFor={`${idPanel}-pregunta`} className="sr-only">
                Tu pregunta
              </label>
              <textarea
                id={`${idPanel}-pregunta`}
                ref={entrada}
                rows={1}
                value={pregunta}
                maxLength={LIMITES_CHATBOT.caracteres}
                placeholder="Escribe tu pregunta…"
                onChange={(evento) => setPregunta(evento.target.value)}
                onKeyDown={(evento) => {
                  if (evento.key === "Enter" && !evento.shiftKey) alEnviar(evento);
                }}
                className="max-h-28 min-h-10 flex-1 resize-none rounded-control border border-borde-fuerte bg-superficie px-3 py-2 text-sm text-texto placeholder:text-texto-suave"
              />
              <Boton type="submit" tamano="icono" aria-label="Enviar" disabled={ocupado || !pregunta.trim()}>
                <Send />
              </Boton>
            </div>
            {datos && <p className="mt-1.5 text-xs text-texto-suave">Te quedan {datos.restantes} mensajes hoy.</p>}
          </form>
        </section>
      )}

      <button
        ref={boton}
        type="button"
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        aria-expanded={abierto}
        aria-controls={abierto ? idPanel : undefined}
        aria-label={abierto ? "Cerrar el asistente virtual" : "Abrir el asistente virtual"}
        className="group relative grid size-15 place-items-center rounded-full bg-marca text-white shadow-elevada ring-4 ring-white/70 transition-colors hover:bg-marca-fuerte focus-visible:outline-offset-4"
      >
        {abierto ? <X className="size-7" aria-hidden="true" /> : <Robot className="robot-flota size-10" />}
        {!abierto && <span className="latido absolute top-0.5 right-0.5 size-3.5 rounded-full border-2 border-white bg-marca-brillo" aria-hidden="true" />}
      </button>
    </div>
  );
}
