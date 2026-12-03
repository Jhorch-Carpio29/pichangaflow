"use client";

import { useState, type FormEvent } from "react";
import { LocateFixed } from "lucide-react";
import { esquemaPerfilComplejo, SERVICIOS, type PerfilCompleto, type Servicio } from "@pichangaflow/shared";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useGuardarPerfil } from "./api";
import { MapaUbicacion, type Punto } from "./mapa-ubicacion";

type Errores = Record<string, string | undefined>;

const texto = (valor: string | null) => valor ?? "";

export function SeccionDatos({ perfil }: { perfil: PerfilCompleto }) {
  const guardar = useGuardarPerfil();
  const [servicios, setServicios] = useState<Servicio[]>(perfil.servicios);
  const [punto, setPunto] = useState<Punto | null>(
    perfil.latitud !== null && perfil.longitud !== null ? { latitud: perfil.latitud, longitud: perfil.longitud } : null,
  );
  const [errores, setErrores] = useState<Errores>({});
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null);

  function alternarServicio(servicio: Servicio, marcado: boolean) {
    setServicios((actuales) => (marcado ? [...actuales, servicio] : actuales.filter((actual) => actual !== servicio)));
  }

  function usarMiUbicacion() {
    setAvisoUbicacion(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setPunto({
          latitud: Math.round(coords.latitude * 1e6) / 1e6,
          longitud: Math.round(coords.longitude * 1e6) / 1e6,
        }),
      () => setAvisoUbicacion("No pudimos obtener tu ubicación. Marca el punto en el mapa."),
    );
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    guardar.reset();

    const datos = Object.fromEntries(new FormData(evento.currentTarget));
    const resultado = esquemaPerfilComplejo.safeParse({
      ...datos,
      servicios,
      latitud: punto?.latitud ?? null,
      longitud: punto?.longitud ?? null,
    });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    guardar.mutate(resultado.data);
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Datos del complejo" descripcion="Lo que verán los jugadores en la página de tu complejo." />
      <CuerpoTarjeta>
        <form onSubmit={enviar} noValidate className="space-y-5">
          {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
          {guardar.isSuccess && <Aviso tono="exito" titulo="Datos guardados" />}

          <Campo etiqueta="Nombre comercial" name="nombre" defaultValue={perfil.nombre} error={errores.nombre} required />
          <AreaTexto
            etiqueta="Descripción (opcional)"
            name="descripcion"
            defaultValue={texto(perfil.descripcion)}
            maxLength={300}
            ayuda="Por ejemplo: 4 canchas de grass sintético con iluminación LED."
            error={errores.descripcion}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Teléfono (opcional)" name="telefono" type="tel" defaultValue={texto(perfil.telefono)} error={errores.telefono} />
            <Campo
              etiqueta="WhatsApp (opcional)"
              name="whatsapp"
              type="tel"
              inputMode="numeric"
              maxLength={9}
              defaultValue={texto(perfil.whatsapp)}
              ayuda="Celular de 9 dígitos."
              error={errores.whatsapp}
            />
          </div>

          <Campo
            etiqueta="Horario de atención (opcional)"
            name="horarioAtencion"
            defaultValue={texto(perfil.horarioAtencion)}
            ayuda="Por ejemplo: lunes a domingo, de 8:00 a 23:00."
            error={errores.horarioAtencion}
          />

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-texto">Servicios</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.entries(SERVICIOS) as [Servicio, string][]).map(([clave, nombre]) => (
                <Casilla key={clave} checked={servicios.includes(clave)} onChange={(evento) => alternarServicio(clave, evento.currentTarget.checked)}>
                  {nombre}
                </Casilla>
              ))}
            </div>
          </fieldset>

          <div className="space-y-3">
            <Campo etiqueta="Dirección (opcional)" name="direccion" defaultValue={texto(perfil.direccion)} error={errores.direccion} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-texto-suave">Toca el mapa para marcar la entrada del complejo, o arrastra el alfiler.</p>
              <Boton variante="secundario" tamano="sm" onClick={usarMiUbicacion}>
                <LocateFixed />
                Usar mi ubicación
              </Boton>
            </div>
            {avisoUbicacion && <Aviso tono="aviso" titulo={avisoUbicacion} />}
            <MapaUbicacion
              punto={punto}
              alCambiar={setPunto}
              etiqueta="Mapa de la ubicación del complejo"
              className="relative z-0 h-72 w-full overflow-hidden rounded-control border border-borde"
            />
            <div className="flex flex-wrap items-center gap-3 text-sm text-texto-suave">
              <span>{punto ? `Punto marcado: ${punto.latitud}, ${punto.longitud}` : "Aún no marcas el punto."}</span>
              {punto && (
                <Boton variante="fantasma" tamano="sm" onClick={() => setPunto(null)}>
                  Quitar punto
                </Boton>
              )}
            </div>
            {errores.latitud && <p className="text-xs text-error">{errores.latitud}</p>}
          </div>

          <div className="flex justify-end border-t border-borde pt-4">
            <Boton type="submit" cargando={guardar.isPending}>
              Guardar datos
            </Boton>
          </div>
        </form>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
