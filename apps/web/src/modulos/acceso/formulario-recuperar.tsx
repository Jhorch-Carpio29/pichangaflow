"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { esquemaRecuperar } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { useRecuperar } from "./api";
import { AVISO_VERIFICACION, useVerificacionHumana } from "./verificacion-humana";

export function FormularioRecuperar() {
  const recuperar = useRecuperar();
  const humano = useVerificacionHumana();
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const resultado = esquemaRecuperar.safeParse({ correo: new FormData(evento.currentTarget).get("correo") });

    if (!resultado.success) {
      setError(resultado.error.issues[0]?.message);
      return;
    }

    if (!humano.listo) return setError(AVISO_VERIFICACION);

    setError(undefined);
    recuperar.mutate({ datos: resultado.data, verificacion: humano.token }, { onSettled: humano.reiniciar });
  }

  if (recuperar.isSuccess) {
    return (
      <Aviso tono="exito" titulo="Revisa tu correo">
        Si el correo tiene una cuenta, te enviamos un enlace para cambiar tu contraseña. Vence en 30 minutos.
      </Aviso>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {(error ?? recuperar.error?.message) && <Aviso tono="error" titulo={error ?? recuperar.error?.message ?? ""} />}
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" required />
      {humano.widget}
      <Boton type="submit" tamano="lg" className="w-full" cargando={recuperar.isPending}>
        Enviar enlace
      </Boton>
      <p className="text-center text-sm">
        <Link href="/ingresar" className="font-medium text-marca-fuerte hover:underline">
          Volver a ingresar
        </Link>
      </p>
    </form>
  );
}
