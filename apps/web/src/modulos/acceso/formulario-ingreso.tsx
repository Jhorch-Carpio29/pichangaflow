"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { esquemaIngreso } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { INICIO_DE_ROL } from "@/config/menus";
import { useParametroDeLaDireccion } from "@/lib/parametro-de-la-direccion";
import { useIngresar } from "./api";
import { AVISO_VERIFICACION, useVerificacionHumana } from "./verificacion-humana";

/** Solo acepta rutas internas, para no redirigir a sitios externos. */
function destinoPedido() {
  const volver = new URLSearchParams(window.location.search).get("volver");
  return volver?.startsWith("/") && !volver.startsWith("//") ? volver : null;
}

export function FormularioIngreso({ conRegistro = false }: { conRegistro?: boolean }) {
  const router = useRouter();
  const ingresar = useIngresar();
  const humano = useVerificacionHumana();
  const [errorValidacion, setErrorValidacion] = useState<string>();
  const llegaPorInvitacion = useParametroDeLaDireccion("bienvenida") === "equipo";

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const datos = new FormData(evento.currentTarget);
    const resultado = esquemaIngreso.safeParse({ correo: datos.get("correo"), clave: datos.get("clave") });

    if (!resultado.success) return setErrorValidacion(resultado.error.issues[0]?.message);
    if (!humano.listo) return setErrorValidacion(AVISO_VERIFICACION);

    setErrorValidacion(undefined);
    ingresar.mutate(
      { datos: resultado.data, verificacion: humano.token },
      { onSuccess: ({ rol }) => router.replace(destinoPedido() ?? INICIO_DE_ROL[rol]), onSettled: humano.reiniciar },
    );
  }

  const error = errorValidacion ?? ingresar.error?.message;

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {llegaPorInvitacion && !error && (
        <Aviso tono="info" titulo="Ya formas parte del equipo">
          Ingresa con tu correo y tu contraseña de siempre. Si no la recuerdas, usa &quot;¿Olvidaste tu contraseña?&quot;.
        </Aviso>
      )}
      {error && <Aviso tono="error" titulo={error} />}
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required />
      <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
      {humano.widget}
      <div className="text-right">
        <Link href="/recuperar" className="text-sm font-medium text-marca-fuerte hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
      <Boton type="submit" tamano="lg" className="w-full" cargando={ingresar.isPending}>
        Ingresar
      </Boton>
      {conRegistro && (
        <p className="text-center text-sm text-texto-suave">
          ¿No tienes cuenta?{" "}
          <Link href="/registrarse" className="font-medium text-marca-fuerte hover:underline">
            Créala gratis
          </Link>
        </p>
      )}
    </form>
  );
}
