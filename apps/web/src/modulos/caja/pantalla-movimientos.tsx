"use client";

import { ArrowDownLeft, ArrowUpRight, ReceiptText, Scale } from "lucide-react";
import { formatearHora, formatearSoles, TIPOS_MOVIMIENTO } from "@pichangaflow/shared";
import { PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useMovimientosDelTurno } from "./api";
import { ExigeTurno } from "./exige-turno";
import { fechaYHora, MontoConSigno, PastillaMedio } from "./montos";

/** Lo que entró, lo que salió y lo que queda, en tres números de color. */
function Totales({ entradas, salidas }: { entradas: number; salidas: number }) {
  const cifras: { titulo: string; valor: number; color: Color; icono: typeof Scale }[] = [
    { titulo: "Entró", valor: entradas, color: "verde", icono: ArrowDownLeft },
    { titulo: "Salió", valor: salidas, color: "coral", icono: ArrowUpRight },
    { titulo: "Neto del turno", valor: entradas - salidas, color: "azul", icono: Scale },
  ];
  return (
    <div className="grid gap-3 px-5 py-4 sm:grid-cols-3 sm:px-6">
      {cifras.map(({ titulo, valor, color, icono: Icono }) => (
        <div key={titulo} className="flex items-center gap-3 rounded-xl border border-borde/70 p-3.5">
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", PASTILLA[color])} aria-hidden="true">
            <Icono className="size-5" />
          </span>
          <div>
            <p className="text-xs text-texto-suave">{titulo}</p>
            <p className="font-titulo text-lg font-bold tabular-nums">{formatearSoles(valor)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ListaMovimientos({ desde }: { desde: string }) {
  const { data, error } = useMovimientosDelTurno(true);

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Movimientos del turno" descripcion={`Todo lo que entró y salió desde el ${fechaYHora(desde)}. No se borra ni se edita.`} />
      {error && (
        <CuerpoTarjeta>
          <Aviso tono="error" titulo={error.message} />
        </CuerpoTarjeta>
      )}
      {!data && !error && (
        <CuerpoTarjeta>
          <Esqueleto className="h-40" />
        </CuerpoTarjeta>
      )}
      {data?.length === 0 && <EstadoVacio icono={ReceiptText} titulo="Sin movimientos aún" descripcion="Los cobros, ventas, ingresos y egresos de tu turno aparecerán aquí." />}
      {data && data.length > 0 && (
        <Totales entradas={data.filter((m) => m.monto > 0).reduce((suma, m) => suma + m.monto, 0)} salidas={-data.filter((m) => m.monto < 0).reduce((suma, m) => suma + m.monto, 0)} />
      )}
      {data && data.length > 0 && (
        <Tabla etiqueta="Movimientos del turno">
          <thead>
            <FilaTitulos>
              <Titulo>Hora</Titulo>
              <Titulo>Tipo</Titulo>
              <Titulo>Medio</Titulo>
              <Titulo>Detalle</Titulo>
              <Titulo className="text-right">Monto</Titulo>
            </FilaTitulos>
          </thead>
          <tbody>
            {[...data].reverse().map((movimiento) => (
              <Fila key={movimiento.id}>
                <Celda className="tabular-nums">{formatearHora(new Date(movimiento.creadoEn))}</Celda>
                <Celda>{TIPOS_MOVIMIENTO[movimiento.tipo]}</Celda>
                <Celda>
                  <PastillaMedio medio={movimiento.medio} />
                </Celda>
                <Celda className="max-w-72 truncate text-texto-suave">
                  {movimiento.motivo ?? "—"}
                  {movimiento.numeroOperacion && ` · N.° ${movimiento.numeroOperacion}`}
                </Celda>
                <Celda className="text-right">
                  <MontoConSigno centimos={movimiento.monto} />
                </Celda>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      )}
    </Tarjeta>
  );
}

/** Movimientos del turno abierto: sin turno, lleva a abrirlo. */
export function PantallaMovimientos() {
  return <ExigeTurno>{(turno) => <ListaMovimientos desde={turno.abiertoEn} />}</ExigeTurno>;
}
