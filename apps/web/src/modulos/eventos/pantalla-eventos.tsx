"use client";

import { useState } from "react";
import { CalendarRange, Plus } from "lucide-react";
import { ESTADOS_EVENTO, type EstadoEvento, type NuevoEvento } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useSesion } from "@/modulos/acceso/api";
import { useEventos, useRegistrarEvento, useTarifasEventos } from "./api";
import { FormularioEvento } from "./formulario-evento";
import { TarjetaEvento } from "./lista-eventos";

const mesActual = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "America/Lima" }).format(new Date());

/** El admin registra un acuerdo hecho fuera del sistema: nace aprobado (RF-EVE-03). */
function RegistrarEvento() {
  const [abierto, setAbierto] = useState(false);
  const { data: tarifas } = useTarifasEventos();
  const registrar = useRegistrarEvento();

  return (
    <Dialogo
      titulo="Registrar evento"
      descripcion="Queda aprobado y aparta los días al instante."
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), registrar.reset())}
      disparador={
        <Boton tamano="sm">
          <Plus />
          Registrar evento
        </Boton>
      }
    >
      {tarifas ? (
        <FormularioEvento
          tarifas={tarifas}
          modo="panel"
          enviando={registrar.isPending}
          error={registrar.error?.message}
          alEnviar={(datos) => registrar.mutate(datos as NuevoEvento, { onSuccess: () => setAbierto(false) })}
        />
      ) : (
        <Esqueleto className="h-64" />
      )}
    </Dialogo>
  );
}

/** Calendario de eventos del mes, filtrable por estado y al día en vivo. */
export function PantallaEventos() {
  const [mes, setMes] = useState(mesActual);
  const [estado, setEstado] = useState<EstadoEvento | "">("");
  const { data: eventos, error } = useEventos({ mes, estado: estado || undefined });
  const { data: sesion } = useSesion();

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Eventos del mes" descripcion="Alquileres por días de canchas o de todo el complejo." acciones={sesion?.rol === "admin_empresa" ? <RegistrarEvento /> : undefined} />
      <CuerpoTarjeta className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Mes" name="mes" type="month" value={mes} onChange={(e) => setMes(e.currentTarget.value)} />
          <Selector
            etiqueta="Estado"
            opciones={[{ valor: "todos", nombre: "Todos" }, ...Object.entries(ESTADOS_EVENTO).map(([valor, nombre]) => ({ valor, nombre }))]}
            valor={estado || "todos"}
            alCambiar={(valor) => setEstado(valor === "todos" ? "" : (valor as EstadoEvento))}
          />
        </div>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!eventos && !error && <Esqueleto className="h-32" />}
        {eventos && eventos.length === 0 && <EstadoVacio icono={CalendarRange} titulo="No hay eventos" descripcion="Registra uno o revisa las solicitudes de los clientes." />}
        {eventos && eventos.length > 0 && (
          <ul className="space-y-3">
            {eventos.map((evento) => (
              <TarjetaEvento key={evento.id} evento={evento} />
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
