"use client";

import { useState, type ComponentProps } from "react";
import { IdCard, Send, UserPlus, Users } from "lucide-react";
import type { Persona, RolPersonal } from "@pichangaflow/shared";
import { PASTILLA, type Color } from "@/components/graficos/paleta";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { CerrarDialogo, Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import { useAccionPersonal, usePersonal } from "./api";
import { FormularioPersonal } from "./formulario-personal";

const NOMBRE_ROL: Record<RolPersonal, string> = { admin_empresa: "Admin de empresa", cajero: "Cajero", garitero: "Garitero" };
/** Cada rol con su color, como en el menú. */
const COLOR_ROL: Record<RolPersonal, Color> = { admin_empresa: "violeta", cajero: "verde", garitero: "azul" };

function estadoDe(persona: Persona): { nombre: string; tono: ComponentProps<typeof Etiqueta>["tono"] } {
  if (!persona.activa) return { nombre: "Desactivada", tono: "neutro" };
  if (!persona.cuentaActivada) return { nombre: "Invitación pendiente", tono: "info" };
  return { nombre: "Activa", tono: "exito" };
}

const formatoFecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Los datos del trabajador que se registraron al invitarlo (013). */
function FichaPersona({ persona }: { persona: Persona }) {
  const ficha = persona.ficha;
  if (!ficha) return null;

  const datos: [string, string | undefined][] = [
    ["DNI", persona.dni ?? undefined],
    ["Celular", ficha.celular],
    ["Fecha de nacimiento", ficha.fechaNacimiento && formatoFecha.format(new Date(`${ficha.fechaNacimiento}T00:00:00Z`))],
    ["Sexo", ficha.sexo && (ficha.sexo === "M" ? "Masculino" : "Femenino")],
    ["Dirección", ficha.direccion],
    ["Distrito", ficha.distrito],
    ["Provincia", ficha.provincia],
    ["Departamento", ficha.departamento],
  ];

  return (
    <Dialogo
      titulo={persona.nombre}
      descripcion="Datos del trabajador en este complejo."
      disparador={
        <Boton variante="fantasma" tamano="icono" aria-label={`Ver la ficha de ${persona.nombre}`}>
          <IdCard />
        </Boton>
      }
    >
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {datos
          .filter(([, valor]) => valor)
          .map(([nombre, valor]) => (
            <div key={nombre}>
              <dt className="text-xs text-texto-suave">{nombre}</dt>
              <dd className="font-medium text-texto">{valor}</dd>
            </div>
          ))}
      </dl>
    </Dialogo>
  );
}

function AccionesPersona({ persona }: { persona: Persona }) {
  const accion = useAccionPersonal(persona.id);

  if (persona.rol === "admin_empresa") return null;

  return (
    <div className="flex items-center justify-end gap-1">
      <FichaPersona persona={persona} />
      {!persona.cuentaActivada && persona.activa && (
        <Boton variante="fantasma" tamano="sm" cargando={accion.isPending} onClick={() => accion.mutate("reenviar")}>
          {!accion.isPending && <Send />}
          Reenviar
        </Boton>
      )}
      {persona.activa ? (
        <Dialogo
          titulo={`Desactivar a ${persona.nombre}`}
          descripcion="Su sesión se cerrará al instante y no podrá ingresar hasta que la reactives."
          disparador={
            <Boton variante="secundario" tamano="sm">
              Desactivar
            </Boton>
          }
        >
          <div className="flex justify-end gap-2">
            <CerrarDialogo asChild>
              <Boton variante="secundario">Cancelar</Boton>
            </CerrarDialogo>
            <CerrarDialogo asChild>
              <Boton variante="peligro" onClick={() => accion.mutate("desactivar")}>
                Desactivar
              </Boton>
            </CerrarDialogo>
          </div>
        </Dialogo>
      ) : (
        <Boton variante="secundario" tamano="sm" cargando={accion.isPending} onClick={() => accion.mutate("reactivar")}>
          Reactivar
        </Boton>
      )}
      {accion.error && <Aviso tono="error" titulo={accion.error.message} className="fixed right-4 bottom-4 z-50 max-w-sm bg-superficie text-left whitespace-normal shadow-elevada" />}
    </div>
  );
}

export function ListaPersonal() {
  const { data: personal, error } = usePersonal();
  const [invitando, setInvitando] = useState(0);
  const [enviado, setEnviado] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">Invita a tu cajero y a tu garitero. Cada uno verá solo lo que necesita.</p>
        <Dialogo
          key={invitando}
          ancho="lg"
          titulo="Invitar personal"
          descripcion="Le enviaremos un enlace para crear su contraseña. Vence en 7 días."
          disparador={
            <Boton>
              <UserPlus />
              Invitar personal
            </Boton>
          }
        >
          <FormularioPersonal
            alTerminar={() => {
              setEnviado(true);
              setInvitando((valor) => valor + 1);
            }}
          />
        </Dialogo>
      </div>

      {enviado && <Aviso tono="exito" titulo="Invitación enviada" />}
      {error && <Aviso tono="error" titulo={error.message} />}

      <Tarjeta className="min-w-0">
        {!personal && !error && (
          <div className="space-y-3 p-5">
            <Esqueleto className="h-5 w-full" />
            <Esqueleto className="h-5 w-2/3" />
          </div>
        )}
        {personal?.length === 0 && <EstadoVacio icono={Users} titulo="Aún no hay personal" descripcion="Invita a tu primer cajero o garitero." />}
        {personal && personal.length > 0 && (
          <Tabla etiqueta="Personal del complejo">
            <thead>
              <FilaTitulos>
                <Titulo>Nombre</Titulo>
                <Titulo>DNI</Titulo>
                <Titulo>Rol</Titulo>
                <Titulo>Estado</Titulo>
                <Titulo className="text-right">Acciones</Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {personal.map((persona) => {
                const estado = estadoDe(persona);
                return (
                  <Fila key={persona.id}>
                    <Celda>
                      <div className="flex items-center gap-3">
                        <Avatar nombre={persona.nombre} color={COLOR_ROL[persona.rol]} />
                        <div className="min-w-0">
                          <p className="font-medium">{persona.nombre}</p>
                          <p className="text-xs text-texto-suave">{persona.correo}</p>
                        </div>
                      </div>
                    </Celda>
                    <Celda>{persona.dni ?? "—"}</Celda>
                    <Celda>
                      <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", PASTILLA[COLOR_ROL[persona.rol]])}>{NOMBRE_ROL[persona.rol]}</span>
                    </Celda>
                    <Celda>
                      <Etiqueta tono={estado.tono}>{estado.nombre}</Etiqueta>
                    </Celda>
                    <Celda className="text-right">
                      <AccionesPersona persona={persona} />
                    </Celda>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </div>
  );
}
