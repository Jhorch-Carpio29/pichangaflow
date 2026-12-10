"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, ScanLine, XCircle } from "lucide-react";
import { RESULTADOS_INGRESO, type ResultadoDeIngreso } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { colorNumero, FONDO, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { Camara } from "@/modulos/tienda/escaner";
import { usePuerta, useValidarEntrada } from "./api";

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** "Válida" o "Rechazada" en grande, para verlo de lejos en la puerta; un toque y sigue la fila (FR-019). */
function Resultado({ resultado, alSeguir }: { resultado: ResultadoDeIngreso; alSeguir: () => void }) {
  const valida = resultado.resultado === "valida";
  const Icono = valida ? CheckCircle2 : XCircle;
  const detalle = valida
    ? [resultado.tipo, resultado.evento].filter(Boolean).join(" · ")
    : resultado.resultado === "usada" && resultado.usadaEn
      ? `Ya se usó a las ${formatoHora.format(new Date(resultado.usadaEn))}`
      : RESULTADOS_INGRESO[resultado.resultado];

  return (
    <div role="alert" className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-6 text-center text-white", valida ? "bg-exito" : "bg-error")}>
      <Icono className="size-28" aria-hidden />
      <p className="text-5xl font-bold">{valida ? "Válida" : "Rechazada"}</p>
      <p className="text-2xl font-semibold">{detalle}</p>
      <Boton variante="secundario" tamano="lg" className="mt-6 text-texto" onClick={alSeguir} autoFocus>
        <ScanLine />
        Siguiente entrada
      </Boton>
    </div>
  );
}

const PASOS: { texto: string; color: Color }[] = [
  { texto: "El administrador genera las entradas del concierto; cada una tiene un QR con su código.", color: "violeta" },
  { texto: "El día del concierto, escanea el QR con la cámara o digita el código si no se lee.", color: "azul" },
  { texto: "Verde: puede entrar (la entrada queda usada). Rojo: no entra, con el motivo. Cada entrada sirve una sola vez.", color: "verde" },
];

/** Lo que hace el garitero en la puerta, en tres pasos. */
function ComoFunciona() {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Cómo funciona" />
      <CuerpoTarjeta>
        <ol className="space-y-3 text-sm text-texto-suave">
          {PASOS.map(({ texto, color }, i) => (
            <li key={i} className="flex gap-3">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", PASTILLA[color])} aria-hidden="true">
                {i + 1}
              </span>
              <span className="pt-1">{texto}</span>
            </li>
          ))}
        </ol>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** El garitero escanea con la cámara o digita el código; solo el día de un concierto confirmado (FR-021). */
export function PantallaEscaner() {
  const { data: puerta, error } = usePuerta();
  const validar = useValidarEntrada();
  const [codigo, setCodigo] = useState("");
  const [camara, setCamara] = useState(false);
  // Cambia en cada lectura para volver a encender la cámara después de mostrar el resultado.
  const [lectura, setLectura] = useState(0);

  const enviar = (texto: string) => {
    if (!puerta?.concierto || !texto.trim()) return;
    validar.mutate({ codigo: texto, eventoId: puerta.concierto.id }, { onSuccess: () => setCodigo("") });
  };
  const alDigitar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    enviar(codigo);
  };
  const seguir = () => {
    validar.reset();
    setLectura((actual) => actual + 1);
  };

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!puerta) return <Esqueleto className="h-64" />;
  if (!puerta.concierto) {
    const proximo = puerta.proximo ? `El próximo es el ${formatoDia.format(new Date(`${puerta.proximo.primerDia}T12:00:00Z`))}: ${puerta.proximo.nombre}.` : "No hay conciertos confirmados por ahora.";
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <EstadoVacio icono={ScanLine} titulo="Hoy no hay concierto" descripcion={`El escáner se activa solo el día de un concierto confirmado. ${proximo}`} />
        <ComoFunciona />
      </div>
    );
  }

  const { aforo } = puerta;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      {validar.data && <Resultado resultado={validar.data} alSeguir={seguir} />}
      <Tarjeta>
        <EncabezadoTarjeta titulo={puerta.concierto.nombre} descripcion={aforo ? `Entraron ${aforo.total.usadas} de ${aforo.total.generadas - aforo.total.anuladas} entradas válidas.` : undefined} />
        <CuerpoTarjeta className="space-y-4">
          {aforo && (
            <div className="flex items-center gap-4 rounded-xl p-4 text-white degradado-violeta">
              <Anillo
                porcentaje={aforo.total.generadas - aforo.total.anuladas > 0 ? Math.round((aforo.total.usadas / (aforo.total.generadas - aforo.total.anuladas)) * 100) : 0}
                color="blanco"
                etiqueta="Aforo del concierto"
                tamano={64}
              />
              <div>
                <p className="text-sm text-white/85">Aforo</p>
                <p className="font-titulo text-2xl font-bold tabular-nums">
                  {aforo.total.usadas} / {aforo.total.generadas - aforo.total.anuladas}
                </p>
              </div>
            </div>
          )}
          {aforo && aforo.tipos.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 text-sm">
              {aforo.tipos.map((tipo, i) => {
                const total = tipo.usadas + tipo.disponibles;
                return (
                  <li key={tipo.nombre} className="space-y-2 rounded-xl border border-borde/70 px-3 py-2.5">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className={cn("size-2.5 rounded-full", FONDO[colorNumero(i)])} aria-hidden="true" />
                      {tipo.nombre}
                    </p>
                    <p className="text-texto-suave tabular-nums">
                      {tipo.usadas} adentro · {tipo.disponibles} por entrar
                    </p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-fondo" aria-hidden="true">
                      <div className={cn("h-full rounded-full", FONDO[colorNumero(i)])} style={{ width: `${total > 0 ? (tipo.usadas / total) * 100 : 0}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {camara ? (
            <div className="space-y-2">
              {!validar.data && !validar.isPending && <Camara key={lectura} alLeer={enviar} indicacion="Apunta al QR de la entrada." />}
              {validar.isPending && <Esqueleto className="aspect-video w-full" />}
              <Boton variante="secundario" className="w-full" onClick={() => setCamara(false)}>
                Apagar la cámara
              </Boton>
            </div>
          ) : (
            <Boton tamano="lg" className="w-full" onClick={() => setCamara(true)}>
              <ScanLine />
              Escanear con la cámara
            </Boton>
          )}
          <form onSubmit={alDigitar} noValidate className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Campo etiqueta="Código de la entrada" name="codigo" autoComplete="off" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.currentTarget.value)} />
            </div>
            <Boton type="submit" variante="secundario" cargando={validar.isPending && !camara}>
              Validar
            </Boton>
          </form>
          <p className="text-xs text-texto-suave">Si el QR no se lee, digita los 16 caracteres que están debajo.</p>
          {validar.error && <Aviso tono="error" titulo={validar.error.message} />}
        </CuerpoTarjeta>
      </Tarjeta>
      <ComoFunciona />
    </div>
  );
}
