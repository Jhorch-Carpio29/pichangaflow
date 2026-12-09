"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { TipoEnlace } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { useParametroDeLaDireccion } from "@/lib/parametro-de-la-direccion";
import { useEnlace, useUsarEnlace } from "./api";

const TEXTOS: Record<TipoEnlace, { boton: string; listo: string }> = {
  invitacion: { boton: "Crear mi contraseña", listo: "Tu cuenta está lista." },
  recuperacion: { boton: "Cambiar mi contraseña", listo: "Tu contraseña cambió. Cerramos tus demás sesiones." },
  confirmacion: { boton: "Confirmar mi correo", listo: "Tu correo quedó confirmado." },
  cambio_correo: { boton: "Usar este correo", listo: "Tu correo cambió. Ingresa con tu correo nuevo." },
};

const SIN_CLAVE: TipoEnlace[] = ["confirmacion", "cambio_correo"];

function Listo({ mensaje }: { mensaje: string }) {
  return (
    <Aviso tono="exito" titulo={mensaje}>
      <Link href="/ingresar" className="font-medium text-marca-fuerte underline">
        Ir a ingresar
      </Link>
    </Aviso>
  );
}

export function UsarEnlace() {
  const token = useParametroDeLaDireccion("token");
  const enlace = useEnlace(token);
  const usar = useUsarEnlace();
  const [error, setError] = useState<string>();

  if (enlace.error || (token === "" && !enlace.isPending)) {
    return (
      <Aviso tono="error" titulo={enlace.error?.message ?? "Este enlace no es válido."}>
        <Link href="/recuperar" className="font-medium underline">
          Pedir un enlace nuevo
        </Link>
      </Aviso>
    );
  }

  if (!enlace.data || !token) return <Esqueleto className="h-40 w-full" />;

  const { tipo, correo } = enlace.data;

  if (usar.isSuccess) return <Listo mensaje={TEXTOS[tipo].listo} />;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (SIN_CLAVE.includes(tipo)) {
      usar.mutate({ token: token ?? "" });
      return;
    }

    const datos = new FormData(evento.currentTarget);
    const clave = String(datos.get("clave") ?? "");

    if (clave.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (clave !== datos.get("repetir")) return setError("Las contraseñas no coinciden.");

    setError(undefined);
    usar.mutate({ token: token ?? "", clave });
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {(error ?? usar.error?.message) && <Aviso tono="error" titulo={error ?? usar.error?.message ?? ""} />}
      <Campo etiqueta="Correo" value={correo} readOnly disabled />
      {!SIN_CLAVE.includes(tipo) && (
        <>
          <Campo etiqueta="Nueva contraseña" name="clave" type="password" autoComplete="new-password" ayuda="Mínimo 8 caracteres." required />
          <Campo etiqueta="Repite la contraseña" name="repetir" type="password" autoComplete="new-password" required />
        </>
      )}
      <Boton type="submit" tamano="lg" className="w-full" cargando={usar.isPending}>
        {TEXTOS[tipo].boton}
      </Boton>
    </form>
  );
}
