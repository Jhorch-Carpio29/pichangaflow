"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as MapaLeaflet, Marker } from "leaflet";

export type Punto = { latitud: number; longitud: number };

const CENTRO_DEL_PERU: [number, number] = [-9.19, -75.02];

/** Alfiler con el color de la marca. Se dibuja con SVG para no depender de imágenes de Leaflet. */
const ALFILER = `<svg viewBox="0 0 24 32" width="28" height="36" aria-hidden="true">
  <path d="M12 0C5.4 0 0 5.4 0 12c0 8.6 12 20 12 20s12-11.4 12-20C24 5.4 18.6 0 12 0z" fill="var(--marca)" stroke="#fff" stroke-width="1.5"/>
  <circle cx="12" cy="12" r="4.5" fill="#fff"/>
</svg>`;

type MapaUbicacionProps = {
  punto: Punto | null;
  /** Sin esta función el mapa es de solo lectura. */
  alCambiar?: (punto: Punto) => void;
  etiqueta: string;
  className?: string;
};

/** Mapa de OpenStreetMap (sin clave ni tarjeta). Se marca el punto con un clic o arrastrando el alfiler. */
export function MapaUbicacion({ punto, alCambiar, etiqueta, className }: MapaUbicacionProps) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaLeaflet | null>(null);
  const alfiler = useRef<Marker | null>(null);
  const colocarAlfiler = useRef<((latitud: number, longitud: number) => void) | null>(null);
  const alCambiarActual = useRef(alCambiar);
  const puntoInicial = useRef(punto);

  useEffect(() => {
    alCambiarActual.current = alCambiar;
  }, [alCambiar]);

  // Leaflet usa `window`, por eso se carga solo en el navegador y una sola vez.
  useEffect(() => {
    let cancelado = false;

    void import("leaflet").then((L) => {
      if (cancelado || !contenedor.current) return;

      const inicial = puntoInicial.current;
      const instancia = L.map(contenedor.current, {
        scrollWheelZoom: false,
        zoomControl: false,
      }).setView(inicial ? [inicial.latitud, inicial.longitud] : CENTRO_DEL_PERU, inicial ? 16 : 5);

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(instancia);
      L.control.zoom({ zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(instancia);
      instancia.attributionControl.setPrefix(false);

      const icono = L.divIcon({
        html: ALFILER,
        className: "",
        iconSize: [28, 36],
        iconAnchor: [14, 36],
      });
      const editable = Boolean(alCambiarActual.current);

      const colocar = (latitud: number, longitud: number) => {
        if (alfiler.current) {
          alfiler.current.setLatLng([latitud, longitud]);
          return;
        }

        alfiler.current = L.marker([latitud, longitud], {
          icon: icono,
          draggable: editable,
          keyboard: false,
        }).addTo(instancia);
        alfiler.current.on("dragend", () => {
          const { lat, lng } = alfiler.current?.getLatLng() ?? {
            lat: latitud,
            lng: longitud,
          };
          alCambiarActual.current?.({
            latitud: redondear(lat),
            longitud: redondear(lng),
          });
        });
      };

      colocarAlfiler.current = colocar;
      if (inicial) colocar(inicial.latitud, inicial.longitud);

      if (editable) {
        instancia.on("click", ({ latlng }) => {
          colocar(latlng.lat, latlng.lng);
          alCambiarActual.current?.({
            latitud: redondear(latlng.lat),
            longitud: redondear(latlng.lng),
          });
        });
      }

      mapa.current = instancia;
    });

    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
      alfiler.current = null;
      colocarAlfiler.current = null;
    };
  }, []);

  // Si el punto cambia desde fuera (por ejemplo, "usar mi ubicación"), se mueve el alfiler.
  useEffect(() => {
    if (!punto || !mapa.current) return;

    const actual = alfiler.current?.getLatLng();
    if (actual && redondear(actual.lat) === punto.latitud && redondear(actual.lng) === punto.longitud) return;

    colocarAlfiler.current?.(punto.latitud, punto.longitud);
    mapa.current.setView([punto.latitud, punto.longitud], Math.max(mapa.current.getZoom(), 16));
  }, [punto]);

  return <div ref={contenedor} role="region" aria-label={etiqueta} className={className} />;
}

/** Seis decimales: precisión de unos 10 cm, más que suficiente. */
function redondear(valor: number) {
  return Math.round(valor * 1e6) / 1e6;
}
