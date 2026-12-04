"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { EstadoCancha, Posicion } from "@pichangaflow/shared";
import { cn } from "@/lib/cn";

export type CanchaEnPlano = {
  id: string;
  nombre: string;
  estado: EstadoCancha;
  plano: Posicion;
  /** Opcional: color propio (por ejemplo, el estado del turno en el mapa en vivo) y su descripción. */
  color?: string;
  detalle?: string;
};

type PlanoProps = {
  canchas: readonly CanchaEnPlano[];
  /** Con esta función el plano se edita; sin ella es de solo lectura (así lo verán las reservas). */
  alMover?: (id: string, posicion: Posicion) => void;
  etiqueta?: string;
  className?: string;
};

/** El plano mide 160 × 100 unidades: la proporción de un terreno rectangular. */
const ANCHO = 160;
const ALTO = 100;
const ESCALA_X = ANCHO / 100;
const CANCHA = { largo: 30, ancho: 19 };

const PASO = 1;
const PASO_LARGO = 5;

/** Mitad de lo que ocupa la cancha según su giro, para que nunca se salga del plano. */
function mitades(giro: Posicion["giro"]) {
  const echada = giro % 180 === 0;
  return { x: (echada ? CANCHA.largo : CANCHA.ancho) / 2, y: (echada ? CANCHA.ancho : CANCHA.largo) / 2 };
}

/** Ajusta la posición (en porcentaje) para que la cancha quede dentro del plano. */
export function ajustarAlPlano({ x, y, giro }: Posicion): Posicion {
  const mitad = mitades(giro);
  const xMin = (mitad.x / ANCHO) * 100;
  const yMin = (mitad.y / ALTO) * 100;
  const redondear = (valor: number) => Math.round(valor * 2) / 2;

  return {
    x: redondear(Math.min(100 - xMin, Math.max(xMin, x))),
    y: redondear(Math.min(100 - yMin, Math.max(yMin, y))),
    giro,
  };
}

const COLORES: Record<EstadoCancha, string> = { activa: "var(--marca)", mantenimiento: "#8a9690", inactiva: "#b8c2bd" };

const NOMBRE_ESTADO: Record<EstadoCancha, string> = { activa: "activa", mantenimiento: "en mantenimiento", inactiva: "desactivada" };

/** Una cancha parada es más angosta: su nombre se corta antes. */
function recortar(nombre: string, giro: Posicion["giro"]) {
  const maximo = giro % 180 === 0 ? 13 : 7;
  return nombre.length > maximo ? `${nombre.slice(0, maximo - 1)}…` : nombre;
}

/** Etiqueta con fondo oscuro para que el nombre se lea sobre las líneas del campo. */
function NombreCancha({ nombre, giro }: { nombre: string; giro: Posicion["giro"] }) {
  const texto = recortar(nombre, giro);
  const ancho = texto.length * 1.9 + 3;

  return (
    <g className="pointer-events-none">
      <rect x={-ancho / 2} y={-3} width={ancho} height={6} rx={3} fill="rgb(0 0 0 / 0.45)" />
      <text textAnchor="middle" dominantBaseline="central" fontSize={3.4} fontWeight={600} fill="#ffffff" className="font-titulo">
        {texto}
      </text>
    </g>
  );
}

/** Dibujo de una cancha: el campo con su línea central, el círculo y las áreas. */
function DibujoCancha({ estado, color }: { estado: EstadoCancha; color?: string }) {
  const { largo, ancho } = CANCHA;
  const lineas = { fill: "none", stroke: "rgb(255 255 255 / 0.75)", strokeWidth: 0.6 };

  return (
    <>
      <rect x={-largo / 2} y={-ancho / 2} width={largo} height={ancho} rx={1.6} fill={color ?? COLORES[estado]} />
      {estado === "mantenimiento" && <rect x={-largo / 2} y={-ancho / 2} width={largo} height={ancho} rx={1.6} fill="url(#plano-rayas)" />}
      <rect x={-largo / 2 + 1.5} y={-ancho / 2 + 1.5} width={largo - 3} height={ancho - 3} rx={0.6} {...lineas} />
      <line x1={0} y1={-ancho / 2 + 1.5} x2={0} y2={ancho / 2 - 1.5} {...lineas} />
      <circle r={2.8} {...lineas} />
      <rect x={-largo / 2 + 1.5} y={-4} width={4} height={8} {...lineas} />
      <rect x={largo / 2 - 5.5} y={-4} width={4} height={8} {...lineas} />
    </>
  );
}

export function Plano({ canchas, alMover, etiqueta = "Plano del complejo", className }: PlanoProps) {
  const lienzo = useRef<SVGSVGElement>(null);
  const [arrastre, setArrastre] = useState<{ id: string; desfase: { x: number; y: number } } | null>(null);
  const editable = Boolean(alMover);

  /** Convierte la posición del puntero a unidades del plano. */
  function puntoEnPlano(evento: PointerEvent) {
    const matriz = lienzo.current?.getScreenCTM()?.inverse();
    if (!matriz) return null;
    const punto = new DOMPoint(evento.clientX, evento.clientY).matrixTransform(matriz);
    return { x: punto.x, y: punto.y };
  }

  function mover(cancha: CanchaEnPlano, cambio: Partial<Posicion>) {
    alMover?.(cancha.id, ajustarAlPlano({ ...cancha.plano, ...cambio }));
  }

  function alPresionar(cancha: CanchaEnPlano, evento: PointerEvent<SVGGElement>) {
    if (!editable) return;
    const punto = puntoEnPlano(evento);
    if (!punto) return;

    lienzo.current?.setPointerCapture(evento.pointerId);
    setArrastre({ id: cancha.id, desfase: { x: punto.x - cancha.plano.x * ESCALA_X, y: punto.y - cancha.plano.y } });
  }

  function alArrastrar(evento: PointerEvent<SVGSVGElement>) {
    const cancha = arrastre && canchas.find((actual) => actual.id === arrastre.id);
    const punto = cancha && puntoEnPlano(evento);
    if (!cancha || !punto || !arrastre) return;

    mover(cancha, { x: (punto.x - arrastre.desfase.x) / ESCALA_X, y: punto.y - arrastre.desfase.y });
  }

  function alTeclear(cancha: CanchaEnPlano, evento: KeyboardEvent<SVGGElement>) {
    const paso = evento.shiftKey ? PASO_LARGO : PASO;
    const { x, y, giro } = cancha.plano;
    const cambios: Record<string, Partial<Posicion>> = {
      ArrowLeft: { x: x - paso },
      ArrowRight: { x: x + paso },
      ArrowUp: { y: y - paso },
      ArrowDown: { y: y + paso },
      r: { giro: ((giro + 90) % 360) as Posicion["giro"] },
      R: { giro: ((giro + 90) % 360) as Posicion["giro"] },
    };

    const cambio = cambios[evento.key];
    if (!cambio) return;

    evento.preventDefault();
    mover(cancha, cambio);
  }

  return (
    <svg
      ref={lienzo}
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      role="group"
      aria-label={etiqueta}
      className={cn("block w-full touch-none rounded-control border border-borde bg-superficie-suave select-none", className)}
      onPointerMove={arrastre ? alArrastrar : undefined}
      onPointerUp={() => setArrastre(null)}
      onPointerCancel={() => setArrastre(null)}
    >
      <defs>
        <pattern id="plano-puntos" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.45" fill="rgb(17 33 29 / 0.16)" />
        </pattern>
        <pattern id="plano-rayas" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="3" stroke="rgb(255 255 255 / 0.28)" strokeWidth="1.2" />
        </pattern>
      </defs>
      <rect width={ANCHO} height={ALTO} fill="url(#plano-puntos)" />

      {canchas.map((cancha) => {
        const { x, y, giro } = cancha.plano;
        const enArrastre = arrastre?.id === cancha.id;

        return (
          <g
            key={cancha.id}
            transform={`translate(${x * ESCALA_X} ${y})`}
            role={editable ? "button" : "img"}
            tabIndex={editable ? 0 : undefined}
            aria-roledescription={editable ? "cancha movible" : undefined}
            aria-label={
              editable
                ? `${cancha.nombre}, ${NOMBRE_ESTADO[cancha.estado]}. Arrástrala, o usa las flechas para moverla y la tecla R para girarla.`
                : `${cancha.nombre}, ${cancha.detalle ?? NOMBRE_ESTADO[cancha.estado]}`
            }
            onPointerDown={(evento) => alPresionar(cancha, evento)}
            onKeyDown={editable ? (evento) => alTeclear(cancha, evento) : undefined}
            className={cn("group outline-none", editable && (enArrastre ? "cursor-grabbing" : "cursor-grab"))}
          >
            <g transform={`rotate(${giro})`} className={cn("transition-opacity", enArrastre && "opacity-85")}>
              <DibujoCancha estado={cancha.estado} color={cancha.color} />
              {/* Contorno de foco: visible al usar el teclado. */}
              <rect
                x={-CANCHA.largo / 2 - 1.2}
                y={-CANCHA.ancho / 2 - 1.2}
                width={CANCHA.largo + 2.4}
                height={CANCHA.ancho + 2.4}
                rx={2.4}
                fill="none"
                stroke="var(--texto)"
                strokeWidth={0.8}
                className="opacity-0 group-focus-visible:opacity-100"
              />
            </g>
            <NombreCancha nombre={cancha.nombre} giro={giro} />
          </g>
        );
      })}
    </svg>
  );
}
