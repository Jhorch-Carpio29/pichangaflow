"use client";

import { useState, type FormEvent } from "react";
import {
  diasDelEvento,
  esquemaNuevoEvento,
  esquemaSolicitudEvento,
  formatearSoles,
  leerSoles,
  TIPOS_EVENTO,
  type NuevoEvento,
  type SolicitudEvento,
  type TarifasEventos,
  type TipoEvento,
} from "@pichangaflow/shared";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { Segmentado } from "@/components/ui/segmentado";
import { Selector } from "@/components/ui/selector";
import { useClientePorDni } from "@/modulos/caja/mostrador/api";
import { TarifasPorDia } from "./tarifas-por-dia";

type Valores = {
  tipo: TipoEvento;
  primerDia: string;
  ultimoDia: string;
  canchas: string[];
  complejo: boolean;
  asistentes: string;
  aforo: string;
  contactoNombre: string;
  contactoCelular: string;
  comentario: string;
  clienteTipo: "cuenta" | "mostrador";
  clienteCorreo: string;
  clienteDni: string;
  total: string;
  motivoAjuste: string;
};

const entero = (texto: string) => (/^\d+$/.test(texto.trim()) ? Number(texto) : Number.NaN);

/** Total que verá el admin: días × tarifa del complejo o la suma de las canchas elegidas (RF-EVE-04). */
export function totalEstimado(tarifas: TarifasEventos, valores: Pick<Valores, "primerDia" | "ultimoDia" | "canchas" | "complejo">): number | null {
  if (!valores.primerDia || !valores.ultimoDia || valores.ultimoDia < valores.primerDia) return null;
  const dias = diasDelEvento(valores.primerDia, valores.ultimoDia);
  if (valores.complejo) return tarifas.complejo === null ? null : dias * tarifas.complejo;
  if (valores.canchas.length === 0) return null;
  return dias * tarifas.canchas.filter(({ id }) => valores.canchas.includes(id)).reduce((suma, { tarifaDia }) => suma + (tarifaDia ?? 0), 0);
}

type Props = {
  tarifas: TarifasEventos;
  /** "cliente" solicita; "panel" registra un acuerdo para un cliente y puede ajustar el total. */
  modo: "cliente" | "panel";
  contactoInicial?: { nombre: string; celular: string };
  enviando: boolean;
  error?: string;
  alEnviar: (datos: SolicitudEvento | NuevoEvento) => void;
};

export function FormularioEvento({ tarifas, modo, contactoInicial, enviando, error, alEnviar }: Props) {
  const [valores, setValores] = useState<Valores>({
    tipo: "campeonato",
    primerDia: "",
    ultimoDia: "",
    canchas: [],
    complejo: false,
    asistentes: "",
    aforo: "",
    contactoNombre: contactoInicial?.nombre ?? "",
    contactoCelular: contactoInicial?.celular ?? "",
    comentario: "",
    clienteTipo: "cuenta",
    clienteCorreo: "",
    clienteDni: "",
    total: "",
    motivoAjuste: "",
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const clienteMostrador = useClientePorDni(modo === "panel" && valores.clienteTipo === "mostrador" ? valores.clienteDni : "");
  const alquilables = tarifas.canchas.filter(({ tarifaDia }) => tarifaDia !== null);
  const total = totalEstimado(tarifas, valores);
  const cambiar = (cambios: Partial<Valores>) => setValores((actuales) => ({ ...actuales, ...cambios }));

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const base = {
      tipo: valores.tipo,
      primerDia: valores.primerDia,
      ultimoDia: valores.ultimoDia || valores.primerDia,
      canchas: valores.complejo ? ("complejo" as const) : valores.canchas,
      asistentes: entero(valores.asistentes),
      aforo: valores.tipo === "concierto" ? entero(valores.aforo) : null,
      contacto: { nombre: valores.contactoNombre, celular: valores.contactoCelular },
      comentario: valores.comentario,
    };

    let resultado;
    if (modo === "cliente") {
      resultado = esquemaSolicitudEvento.safeParse(base);
    } else {
      const ajustado = valores.total.trim() ? (leerSoles(valores.total) ?? -1) : undefined;
      const cliente = valores.clienteTipo === "cuenta" ? { tipo: "cuenta" as const, correo: valores.clienteCorreo } : { tipo: "mostrador" as const, id: clienteMostrador.data?.id ?? "" };
      resultado = esquemaNuevoEvento.safeParse({ ...base, cliente, total: ajustado, motivoAjuste: valores.motivoAjuste.trim() || undefined });
    }

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [path.join("."), message])));
      return;
    }
    setErrores({});
    alEnviar(resultado.data);
  }

  const sinEspacios = alquilables.length === 0 && tarifas.complejo === null;

  // Sin tarifa por día no hay qué alquilar: el admin la fija aquí mismo y el formulario aparece solo.
  if (sinEspacios && modo === "panel") {
    return (
      <div className="space-y-4">
        <Aviso tono="aviso" titulo="Primero fija la tarifa por día">
          Los eventos se cobran por día. Escribe cuánto cobras por día en cada cancha (o por todo el complejo) y guarda: luego podrás registrar el evento aquí mismo. También
          está en Complejo → Horarios y tarifas.
        </Aviso>
        <TarifasPorDia />
      </div>
    );
  }
  if (sinEspacios) {
    return <Aviso tono="aviso" titulo="Este complejo aún no alquila por días.">Escríbele al complejo por WhatsApp para coordinar tu evento.</Aviso>;
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">

      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Tipo de evento"
          opciones={Object.entries(TIPOS_EVENTO).map(([valor, nombre]) => ({ valor, nombre }))}
          valor={valores.tipo}
          alCambiar={(tipo) => cambiar({ tipo: tipo as TipoEvento })}
        />
        <Campo etiqueta="Asistentes estimados" name="asistentes" inputMode="numeric" value={valores.asistentes} onChange={(e) => cambiar({ asistentes: e.currentTarget.value })} error={errores.asistentes} />
        <Campo etiqueta="Primer día" name="primerDia" type="date" value={valores.primerDia} onChange={(e) => cambiar({ primerDia: e.currentTarget.value })} error={errores.primerDia} />
        <Campo
          etiqueta="Último día"
          name="ultimoDia"
          type="date"
          value={valores.ultimoDia}
          min={valores.primerDia || undefined}
          onChange={(e) => cambiar({ ultimoDia: e.currentTarget.value })}
          ayuda="Déjalo vacío si es un solo día."
          error={errores.ultimoDia}
        />
        {valores.tipo === "concierto" && (
          <Campo etiqueta="Aforo del concierto" name="aforo" inputMode="numeric" value={valores.aforo} onChange={(e) => cambiar({ aforo: e.currentTarget.value })} ayuda="Máximo de entradas que se generarán." error={errores.aforo} />
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-texto">Espacios</legend>
        {tarifas.complejo !== null && (
          <Casilla checked={valores.complejo} onChange={(e) => cambiar({ complejo: e.currentTarget.checked })}>
            Todo el complejo · {formatearSoles(tarifas.complejo)} por día
          </Casilla>
        )}
        {!valores.complejo &&
          alquilables.map((cancha) => (
            <Casilla
              key={cancha.id}
              checked={valores.canchas.includes(cancha.id)}
              onChange={(e) => cambiar({ canchas: e.currentTarget.checked ? [...valores.canchas, cancha.id] : valores.canchas.filter((id) => id !== cancha.id) })}
            >
              {cancha.nombre} · {formatearSoles(cancha.tarifaDia ?? 0)} por día
            </Casilla>
          ))}
        {errores.canchas && <p className="text-sm text-error">{errores.canchas}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre de contacto" name="contactoNombre" autoComplete="name" value={valores.contactoNombre} onChange={(e) => cambiar({ contactoNombre: e.currentTarget.value })} error={errores["contacto.nombre"]} />
        <Campo etiqueta="Celular de contacto" name="contactoCelular" inputMode="tel" autoComplete="tel" value={valores.contactoCelular} onChange={(e) => cambiar({ contactoCelular: e.currentTarget.value })} error={errores["contacto.celular"]} />
      </div>
      <AreaTexto etiqueta="Comentario (opcional)" name="comentario" rows={2} value={valores.comentario} onChange={(e) => cambiar({ comentario: e.currentTarget.value })} error={errores.comentario} />

      {modo === "panel" && (
        <div className="space-y-4 rounded-tarjeta border border-borde p-4">
          <Segmentado
            etiqueta="Cliente"
            nombre="cliente-tipo"
            opciones={[
              { valor: "cuenta", nombre: "Con cuenta" },
              { valor: "mostrador", nombre: "De mostrador" },
            ]}
            valor={valores.clienteTipo}
            alCambiar={(clienteTipo) => cambiar({ clienteTipo })}
          />
          {valores.clienteTipo === "cuenta" ? (
            <Campo etiqueta="Correo del cliente" name="clienteCorreo" type="email" value={valores.clienteCorreo} onChange={(e) => cambiar({ clienteCorreo: e.currentTarget.value })} error={errores["cliente.correo"]} />
          ) : (
            <Campo
              etiqueta="DNI del cliente"
              name="clienteDni"
              inputMode="numeric"
              value={valores.clienteDni}
              onChange={(e) => cambiar({ clienteDni: e.currentTarget.value })}
              ayuda={clienteMostrador.data ? `Cliente: ${clienteMostrador.data.nombre}` : clienteMostrador.data === null ? "No está registrado: regístralo en Nueva reserva." : "Lo buscamos al escribir los 8 dígitos."}
              error={errores["cliente.id"] ? "Busca un cliente registrado por su DNI." : undefined}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Total acordado (S/)" name="total" inputMode="decimal" placeholder={total === null ? "" : (total / 100).toFixed(2)} value={valores.total} onChange={(e) => cambiar({ total: e.currentTarget.value })} ayuda="Vacío: se usa el total calculado." error={errores.total} />
            {valores.total.trim() !== "" && <Campo etiqueta="Motivo del cambio" name="motivoAjuste" value={valores.motivoAjuste} onChange={(e) => cambiar({ motivoAjuste: e.currentTarget.value })} error={errores.motivoAjuste} />}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-4">
        <p className="text-texto-suave">
          Total {modo === "panel" && valores.total.trim() ? "calculado" : "estimado"}: <span className="text-xl font-semibold text-texto tabular-nums">{total === null ? "—" : formatearSoles(total)}</span>
        </p>
        <Boton type="submit" cargando={enviando} disabled={sinEspacios}>
          {modo === "cliente" ? "Enviar solicitud" : "Registrar evento"}
        </Boton>
      </div>
      {error && <Aviso tono="error" titulo={error} />}
    </form>
  );
}
