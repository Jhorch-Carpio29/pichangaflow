"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { esquemaRegistro } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { conVolver } from "@/lib/volver";
import { useRegistrar } from "./api";
import { AVISO_VERIFICACION, useVerificacionHumana } from "./verificacion-humana";

type Errores = Record<string, string | undefined>;

export function FormularioRegistro() {
  const registrar = useRegistrar();
  const humano = useVerificacionHumana();
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const datos = new FormData(evento.currentTarget);
    const resultado = esquemaRegistro.safeParse({
      nombre: datos.get("nombre"),
      correo: datos.get("correo"),
      clave: datos.get("clave"),
      aceptaDatos: datos.get("aceptaDatos") === "si",
    });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    if (!humano.listo) return setErrores({ general: AVISO_VERIFICACION });

    setErrores({});
    registrar.mutate({ datos: resultado.data, verificacion: humano.token }, { onSettled: humano.reiniciar });
  }

  if (registrar.isSuccess) {
    return (
      <Aviso tono="exito" titulo="Revisa tu correo">
        Te enviamos un enlace para confirmar tu cuenta. Vence en 24 horas.{" "}
        <Link href={conVolver("/ingresar")} className="font-medium text-marca-fuerte underline">
          Ir a ingresar
        </Link>
      </Aviso>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {(errores.general ?? registrar.error?.message) && <Aviso tono="error" titulo={errores.general ?? registrar.error?.message ?? ""} />}
      <Campo etiqueta="Nombre completo" name="nombre" autoComplete="name" error={errores.nombre} required />
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" error={errores.correo} required />
      <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="new-password" ayuda="Mínimo 8 caracteres." error={errores.clave} required />
      <Casilla name="aceptaDatos" value="si" error={errores.aceptaDatos}>
        Acepto los términos de uso y el tratamiento de mis datos personales según la Ley 29733. Solo se usan para gestionar mis reservas.
      </Casilla>
      {humano.widget}
      <Boton type="submit" tamano="lg" className="w-full" cargando={registrar.isPending}>
        Crear cuenta
      </Boton>
      <p className="text-center text-sm text-texto-suave">
        ¿Ya tienes cuenta?{" "}
        <Link href={conVolver("/ingresar")} className="font-medium text-marca-fuerte hover:underline">
          Ingresa
        </Link>
      </p>
    </form>
  );
}
