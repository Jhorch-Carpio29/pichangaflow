"use client";

import { ReceiptText } from "lucide-react";
import { formatearHora, MEDIOS_CAJA, TIPOS_MOVIMIENTO } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useMovimientosDelTurno } from "./api";
import { ExigeTurno } from "./exige-turno";
import { fechaYHora, MontoConSigno } from "./montos";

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
                <Celda>{MEDIOS_CAJA[movimiento.medio]}</Celda>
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
