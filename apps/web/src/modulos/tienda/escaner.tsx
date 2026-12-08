"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, ScanBarcode } from "lucide-react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";

/** Lo mínimo de la API `BarcodeDetector` del navegador (Chrome y Android), que TypeScript aún no trae. */
type DetectorDeCodigos = { detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type ConstructorDetector = new (opciones: { formats: string[] }) => DetectorDeCodigos;

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];

/**
 * Lee con la cámara trasera. Usa `BarcodeDetector` si el navegador lo tiene; si no (Safari),
 * carga `@zxing/browser` en ese momento, así no pesa en la página para quien no usa la cámara.
 */
export function Camara({ alLeer, indicacion = "Apunta al código de barras del producto." }: { alLeer: (codigo: string) => void; indicacion?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  // La cámara se abre una sola vez aunque cambie quién escucha.
  const alLeerActual = useRef(alLeer);
  useEffect(() => {
    alLeerActual.current = alLeer;
  });

  useEffect(() => {
    let activo = true;
    let detener = () => {};
    const leido = (codigo: string) => {
      if (!activo) return;
      activo = false;
      detener();
      alLeerActual.current(codigo);
    };

    async function empezar() {
      const elemento = video.current;
      if (!elemento) return;
      const Detector = (window as unknown as { BarcodeDetector?: ConstructorDetector }).BarcodeDetector;

      if (Detector) {
        const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        detener = () => flujo.getTracks().forEach((pista) => pista.stop());
        if (!activo) return detener();
        elemento.srcObject = flujo;
        await elemento.play();
        const detector = new Detector({ formats: FORMATOS });
        const buscar = async () => {
          if (!activo) return;
          const [codigo] = await detector.detect(elemento).catch(() => []);
          if (codigo?.rawValue) return leido(codigo.rawValue);
          setTimeout(buscar, 250);
        };
        void buscar();
        return;
      }

      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const controles = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: "environment" } }, elemento, (resultado) => {
        if (resultado) leido(resultado.getText());
      });
      detener = () => controles.stop();
      if (!activo) detener();
    }

    empezar().catch(() => setError("No pudimos abrir la cámara. Revisa el permiso del navegador o escribe el código."));
    return () => {
      activo = false;
      detener();
    };
  }, []);

  return (
    <div className="space-y-3">
      {error && <Aviso tono="error" titulo={error} />}
      <video ref={video} muted playsInline className="aspect-video w-full rounded-control bg-menu object-cover" aria-label="Vista de la cámara" />
      <p className="text-center text-sm text-texto-suave">{indicacion}</p>
    </div>
  );
}

/**
 * Agrega productos por código (FR-017). Un lector USB escribe como un teclado y termina con Enter,
 * así que basta con este campo enfocado; también se puede digitar o usar la cámara.
 */
export function LectorDeCodigo({ alLeer, ocupado }: { alLeer: (codigo: string) => void; ocupado?: boolean }) {
  const campo = useRef<HTMLInputElement>(null);
  const [codigo, setCodigo] = useState("");
  const [camara, setCamara] = useState(false);

  useEffect(() => campo.current?.focus(), []);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const limpio = codigo.trim();
    if (!limpio) return;
    alLeer(limpio);
    setCodigo("");
  }

  return (
    <form onSubmit={enviar} className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Campo ref={campo} etiqueta="Código de barras" placeholder="Escanea o escribe y pulsa Enter" autoComplete="off" value={codigo} onChange={(evento) => setCodigo(evento.target.value)} />
      </div>
      <Boton type="submit" variante="secundario" cargando={ocupado} aria-label="Agregar por código">
        <ScanBarcode />
      </Boton>
      <Dialogo
        titulo="Escanear con la cámara"
        abierto={camara}
        alCambiarAbierto={setCamara}
        disparador={
          <Boton type="button" variante="secundario" aria-label="Escanear con la cámara">
            <Camera />
          </Boton>
        }
      >
        {camara && (
          <Camara
            alLeer={(leido) => {
              setCamara(false);
              alLeer(leido);
            }}
          />
        )}
      </Dialogo>
    </form>
  );
}
