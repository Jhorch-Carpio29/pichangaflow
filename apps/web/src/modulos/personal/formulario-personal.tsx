"use client";

import { useState, type FormEvent } from "react";
import { esquemaInvitarPersonal } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Selector } from "@/components/ui/selector";
import { CampoDni } from "@/modulos/externos/campos-documento";
import { useInvitarPersonal } from "./api";

const ROLES = [
  { valor: "cajero", nombre: "Cajero" },
  { valor: "garitero", nombre: "Garitero" },
];

/** Radix no acepta un valor vacío: "sin" es "no indicado". */
const SEXOS = [
  { valor: "sin", nombre: "Sin indicar" },
  { valor: "M", nombre: "Masculino" },
  { valor: "F", nombre: "Femenino" },
];

type Errores = Record<string, string | undefined>;

/**
 * Invitación del personal con su ficha (013). El DNI va primero: con Factiliza llena nombre,
 * dirección, ubigeo, fecha de nacimiento y sexo. Todo es opcional salvo el nombre, el correo y el rol.
 */
export function FormularioPersonal({ alTerminar }: { alTerminar: () => void }) {
  const invitar = useInvitarPersonal();
  const [rol, setRol] = useState("cajero");
  const [sexo, setSexo] = useState("sin");
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const resultado = esquemaInvitarPersonal.safeParse({ ...Object.fromEntries(new FormData(evento.currentTarget)), rol });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    invitar.mutate(resultado.data, { onSuccess: alTerminar });
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {invitar.error && <Aviso tono="error" titulo={invitar.error.message} />}
      <CampoDni
        etiqueta="DNI (opcional)"
        name="dni"
        completo
        ayuda="Escríbelo primero: llenamos sus datos desde RENIEC."
        rellenar={(persona) => ({
          nombre: persona.nombreCompleto,
          fechaNacimiento: persona.fechaNacimiento,
          direccion: persona.direccion,
          distrito: persona.distrito,
          provincia: persona.provincia,
          departamento: persona.departamento,
        })}
        alEncontrar={(persona) => persona.sexo && setSexo((actual) => (actual === "sin" ? (persona.sexo as string) : actual))}
        error={errores.dni}
      />
      <Campo etiqueta="Nombre completo" name="nombre" maxLength={80} error={errores.nombre} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Correo" name="correo" type="email" error={errores.correo} required />
        <Selector etiqueta="Rol" valor={rol} alCambiar={setRol} opciones={ROLES} />
      </div>

      <fieldset className="space-y-4 rounded-control border border-borde p-4">
        <legend className="px-1 text-sm font-semibold text-texto">Datos del trabajador (opcionales)</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Celular" name="celular" type="tel" inputMode="numeric" maxLength={9} placeholder="9XXXXXXXX" error={errores.celular} />
          <Campo etiqueta="Fecha de nacimiento" name="fechaNacimiento" type="date" error={errores.fechaNacimiento} />
          <div>
            <Selector etiqueta="Sexo" valor={sexo} alCambiar={setSexo} opciones={SEXOS} />
            <input type="hidden" name="sexo" value={sexo === "sin" ? "" : sexo} />
          </div>
        </div>
        <Campo etiqueta="Dirección" name="direccion" maxLength={160} error={errores.direccion} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Distrito" name="distrito" maxLength={60} error={errores.distrito} />
          <Campo etiqueta="Provincia" name="provincia" maxLength={60} error={errores.provincia} />
          <Campo etiqueta="Departamento" name="departamento" maxLength={60} error={errores.departamento} />
        </div>
      </fieldset>

      <div className="flex justify-end">
        <Boton type="submit" cargando={invitar.isPending}>
          Enviar invitación
        </Boton>
      </div>
    </form>
  );
}
