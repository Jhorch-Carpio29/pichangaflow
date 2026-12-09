"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import type { Entrada } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Selector } from "@/components/ui/selector";
import { useDetalleEvento, useMisEventos } from "../api";
import { useEntradas } from "./api";
import { nombreConcierto } from "./panel-entradas";

const TODOS = "todos";

/** Los QR se dibujan en el navegador con `qrcode`, cargada solo en esta pantalla. */
function useQrs(entradas: Entrada[]) {
  const [qrs, setQrs] = useState<Map<string, string>>();
  useEffect(() => {
    let vigente = true;
    void import("qrcode").then(async ({ toString }) => {
      const pares = await Promise.all(entradas.map(async ({ codigo }) => [codigo, await toString(codigo, { type: "svg", margin: 1, errorCorrectionLevel: "M" })] as const));
      if (vigente) setQrs(new Map(pares));
    });
    return () => {
      vigente = false;
    };
  }, [entradas]);
  return qrs;
}

/** Una hoja A4 con un QR por entrada, para imprimir o guardar como PDF (FR-016). */
export function ImprimirEntradas({ id, desdeCuenta = false }: { id: string; desdeCuenta?: boolean }) {
  const { data: detalle, error: errorDetalle } = useDetalleEvento(desdeCuenta ? null : id);
  const { data: misEventos, error: errorMios } = useMisEventos(desdeCuenta);
  const errorEvento = errorDetalle ?? errorMios;
  const { data: entradas, error } = useEntradas(id);
  const [tipo, setTipo] = useState(TODOS);
  const tipos = [...new Set((entradas ?? []).map((entrada) => entrada.tipo))];
  const todas = useMemo(() => (entradas ?? []).filter((entrada) => entrada.estado === "valida"), [entradas]);
  const validas = todas.filter((entrada) => tipo === TODOS || entrada.tipo === tipo);
  const qrs = useQrs(todas);
  const evento = desdeCuenta ? misEventos?.find((mio) => mio.id === id) : detalle?.evento;

  return (
    <div className="space-y-5">
      <Boton comoHijo variante="fantasma" tamano="sm">
        <Link href={desdeCuenta ? "/cuenta/eventos" : `/panel/eventos/${id}`}>
          <ArrowLeft />
          {desdeCuenta ? "Mis eventos" : "Volver al concierto"}
        </Link>
      </Boton>
      {(error ?? errorEvento) && <Aviso tono="error" titulo={(error ?? errorEvento)?.message ?? ""} />}
      {(!entradas || !evento) && !error && !errorEvento && <Esqueleto className="h-64" />}
      {entradas && evento && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Selector etiqueta="Tipo" valor={tipo} alCambiar={setTipo} opciones={[{ valor: TODOS, nombre: "Todos los tipos" }, ...tipos.map((nombre) => ({ valor: nombre, nombre }))]} />
            <Boton onClick={() => window.print()} disabled={!qrs || validas.length === 0}>
              <Printer />
              Imprimir o guardar PDF ({validas.length})
            </Boton>
          </div>
          <p className="text-sm text-texto-suave">Solo se imprimen las entradas válidas; las usadas y anuladas no salen.</p>
          {!qrs && validas.length > 0 && <Esqueleto className="h-64" />}
          {qrs && (
            <section className="zona-impresion grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3" data-formato="a4" aria-label="Entradas para imprimir">
              {validas.map((entrada) => (
                <article key={entrada.id} className="break-inside-avoid rounded-control border border-borde p-3 text-center">
                  <p className="text-xs font-semibold">{nombreConcierto(evento)}</p>
                  <p className="text-sm font-bold">{entrada.tipo}</p>
                  {/* El SVG lo genera `qrcode` en el navegador a partir del código, sin datos del usuario. */}
                  <div className="mx-auto my-2 w-32" dangerouslySetInnerHTML={{ __html: qrs.get(entrada.codigo) ?? "" }} />
                  <p className="font-mono text-xs tracking-wider">{entrada.codigo.replace(/(.{4})(?=.)/g, "$1-")}</p>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
