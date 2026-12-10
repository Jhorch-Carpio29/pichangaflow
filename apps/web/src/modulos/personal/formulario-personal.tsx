"use client";

import { useState, type FormEvent } from "react";
import { esquemaInvitarPersonal } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { CampoDni } from "@/modulos/externos/campos-documento";
import { Selector } from "@/components/ui/selector";
import { useInvitarPersonal } from "./api";

const ROLES = [
  { valor: "cajero", nombre: "Cajero" },
  { valor: "garitero", nombre: "Garitero" },
];

type Errores = Record<string, string | undefined>;

export function FormularioPersonal({ alTerminar }: { alTerminar: () => void }) {
  const invitar = useInvitarPersonal();
  const [rol, setRol] = useState("cajero");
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
      <Campo etiqueta="Nombre completo" name="nombre" error={errores.nombre} required />
      <Campo etiqueta="Correo" name="correo" type="email" error={errores.correo} required />
      <CampoDni etiqueta="DNI (opcional)" name="dni" rellenar="nombre" error={errores.dni} />
      <Selector etiqueta="Rol" valor={rol} alCambiar={setRol} opciones={ROLES} />
      <div className="flex justify-end">
        <Boton type="submit" cargando={invitar.isPending}>
          Enviar invitación
        </Boton>
      </div>
    </form>
  );
}
