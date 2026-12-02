"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { esquemaIngreso } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { useIngresar } from "./api";

/** Solo acepta rutas internas, para no redirigir a sitios externos. */
function destinoSeguro() {
  const volver = new URLSearchParams(window.location.search).get("volver");
  return volver?.startsWith("/") && !volver.startsWith("//") ? volver : "/";
}

export function FormularioIngreso() {
  const router = useRouter();
  const ingresar = useIngresar();
  const [errorValidacion, setErrorValidacion] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const datos = new FormData(evento.currentTarget);
    const resultado = esquemaIngreso.safeParse({ correo: datos.get("correo"), clave: datos.get("clave") });

    if (!resultado.success) {
      setErrorValidacion(resultado.error.issues[0]?.message);
      return;
    }

    setErrorValidacion(undefined);
    ingresar.mutate(resultado.data, { onSuccess: () => router.replace(destinoSeguro()) });
  }

  const error = errorValidacion ?? ingresar.error?.message;

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {error && <Aviso tono="error" titulo={error} />}
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required />
      <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
      <Boton type="submit" tamano="lg" className="w-full" cargando={ingresar.isPending}>
        Ingresar
      </Boton>
    </form>
  );
}
