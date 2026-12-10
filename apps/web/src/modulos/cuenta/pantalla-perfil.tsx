"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, Mail, UserRound } from "lucide-react";
import { esquemaCambioClave, esquemaCambioCorreo, esquemaCambioPerfil, type Perfil } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { CampoDni } from "@/modulos/externos/campos-documento";
import { Esqueleto } from "@/components/ui/esqueleto";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useCambiarClave, useGuardarPerfil, usePedirCambioCorreo, usePerfil } from "./api";

type Errores = Record<string, string | undefined>;
const erroresDe = (issues: { path: PropertyKey[]; message: string }[]): Errores => Object.fromEntries(issues.map(({ path, message }) => [String(path[0]), message]));
const datosDe = (evento: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(evento.currentTarget));

function TarjetaDatos({ perfil }: { perfil: Perfil }) {
  const guardar = useGuardarPerfil();
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    guardar.reset();
    const resultado = esquemaCambioPerfil.safeParse(datosDe(evento));
    if (!resultado.success) return setErrores(erroresDe(resultado.error.issues));
    setErrores({});
    guardar.mutate(resultado.data);
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Mis datos" descripcion="El complejo los usa para reconocerte y contactarte por tus reservas." />
      <CuerpoTarjeta>
        <form onSubmit={enviar} noValidate className="space-y-4">
          {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
          {guardar.isSuccess && <Aviso tono="exito" titulo="Datos guardados" />}
          <Campo etiqueta="Nombre completo" name="nombre" defaultValue={perfil.nombre} maxLength={80} autoComplete="name" error={errores.nombre} />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoDni etiqueta="DNI (opcional)" name="dni" defaultValue={perfil.dni ?? ""} rellenar={(persona) => ({ nombre: persona.nombreCompleto })} error={errores.dni} />
            <Campo etiqueta="Celular (opcional)" name="celular" type="tel" defaultValue={perfil.celular ?? ""} inputMode="numeric" maxLength={9} autoComplete="tel-national" ayuda="Para que el complejo te avise si algo cambia." error={errores.celular} />
          </div>
          <div className="flex justify-end">
            <Boton type="submit" cargando={guardar.isPending}>
              {!guardar.isPending && <UserRound />}
              Guardar datos
            </Boton>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function TarjetaCorreo({ perfil }: { perfil: Perfil }) {
  const pedir = usePedirCambioCorreo();
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    pedir.reset();
    const resultado = esquemaCambioCorreo.safeParse(datosDe(evento));
    if (!resultado.success) return setError(resultado.error.issues[0]?.message);
    setError(undefined);
    pedir.mutate(resultado.data.correo, { onSuccess: () => (evento.target as HTMLFormElement).reset() });
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Correo" descripcion={`Ingresas con ${perfil.correo}.`} />
      <CuerpoTarjeta>
        <form onSubmit={enviar} noValidate className="space-y-4">
          {pedir.error && <Aviso tono="error" titulo={pedir.error.message} />}
          {perfil.correoPendiente && (
            <Aviso tono="info" titulo="Falta confirmar tu correo nuevo">
              Abre el enlace que enviamos a {perfil.correoPendiente}. Hasta entonces sigues ingresando con tu correo actual.
            </Aviso>
          )}
          <Campo etiqueta="Correo nuevo" name="correo" type="email" autoComplete="email" error={error} />
          <div className="flex justify-end">
            <Boton type="submit" variante="secundario" cargando={pedir.isPending}>
              {!pedir.isPending && <Mail />}
              Enviar enlace de confirmación
            </Boton>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

function TarjetaClave() {
  const cambiar = useCambiarClave();
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    cambiar.reset();
    const formulario = evento.currentTarget;
    const resultado = esquemaCambioClave.safeParse(datosDe(evento));
    if (!resultado.success) return setErrores(erroresDe(resultado.error.issues));
    setErrores({});
    cambiar.mutate(resultado.data, { onSuccess: () => formulario.reset() });
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Contraseña" descripcion="Al cambiarla se cierran tus sesiones en otros equipos." />
      <CuerpoTarjeta>
        <form onSubmit={enviar} noValidate className="space-y-4">
          {cambiar.error && <Aviso tono="error" titulo={cambiar.error.message} />}
          {cambiar.isSuccess && <Aviso tono="exito" titulo="Contraseña cambiada" />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Contraseña actual" name="actual" type="password" autoComplete="current-password" error={errores.actual} />
            <Campo etiqueta="Contraseña nueva" name="nueva" type="password" autoComplete="new-password" ayuda="Al menos 8 caracteres." error={errores.nueva} />
          </div>
          <div className="flex justify-end">
            <Boton type="submit" variante="secundario" cargando={cambiar.isPending}>
              {!cambiar.isPending && <KeyRound />}
              Cambiar contraseña
            </Boton>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** "Mi perfil" (RF-CLI-01). */
export function PantallaPerfil() {
  const { data: perfil, error } = usePerfil();
  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!perfil) return <Esqueleto className="h-96" />;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <TarjetaDatos perfil={perfil} />
      <div className="space-y-5">
        <TarjetaCorreo perfil={perfil} />
        <TarjetaClave />
      </div>
    </div>
  );
}
