"use client";

import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { formatearSoles, type SolicitudEvento } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useSesion } from "@/modulos/acceso/api";
import { useSolicitarEvento, useTarifasEventos } from "./api";
import { FormularioEvento } from "./formulario-evento";

/** El cliente pide alquilar canchas o el complejo por días (RF-EVE-01, RF-EVE-02). */
export function PantallaSolicitar() {
  const { data: tarifas, error } = useTarifasEventos();
  const { data: sesion } = useSesion();
  const solicitar = useSolicitarEvento();

  if (solicitar.data) {
    return (
      <Tarjeta>
        <CuerpoTarjeta>
          <EstadoVacio
            icono={CircleCheck}
            titulo="Solicitud enviada"
            descripcion={`El complejo la revisará y te avisará. Total estimado: ${formatearSoles(solicitar.data.total)}.`}
            accion={
              <Boton comoHijo>
                <Link href="/cuenta/eventos">Ver mis eventos</Link>
              </Boton>
            }
          />
        </CuerpoTarjeta>
      </Tarjeta>
    );
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Tu evento" descripcion="Alquila canchas o todo el complejo por uno o varios días. El complejo aprueba tu pedido." />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!tarifas && !error && <Esqueleto className="h-64" />}
        {tarifas && (
          <FormularioEvento
            key={sesion?.nombre ?? ""}
            tarifas={tarifas}
            modo="cliente"
            contactoInicial={sesion ? { nombre: sesion.nombre, celular: "" } : undefined}
            enviando={solicitar.isPending}
            error={solicitar.error?.message}
            alEnviar={(datos) => solicitar.mutate(datos as SolicitudEvento)}
          />
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
