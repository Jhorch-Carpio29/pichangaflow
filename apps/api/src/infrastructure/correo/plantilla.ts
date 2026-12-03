import type { Correo } from "../../application/puertos/acceso";

const COLOR_MARCA = "#00875a";
const COLOR_TEXTO = "#11211d";
const COLOR_SUAVE = "#55665f";

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (caracter) => `&#${caracter.charCodeAt(0)};`);
}

function firma(marca: Correo["marca"]): string {
  return marca ? `${marca.nombre} · Con tecnología de PichangaFlow` : "PichangaFlow · Hecho en Perú";
}

/** Versión de solo texto, para clientes de correo sin HTML. */
export function textoPlano({ texto, enlace, marca }: Correo): string {
  return [texto, enlace ? `\n${enlace}` : "", `\n—\n${firma(marca)}`].join("\n");
}

/** Cabecera: el logo del complejo si lo tiene; si no, su nombre (o el de PichangaFlow). */
function cabecera(marca: Correo["marca"]): string {
  if (marca?.logoUrl) {
    return `<img src="${escapar(marca.logoUrl)}" alt="" height="40" style="display:inline-block;height:40px;max-width:160px;border:0;vertical-align:middle;background:#ffffff;border-radius:8px;padding:4px"><span style="vertical-align:middle;margin-left:12px">${escapar(marca.nombre)}</span>`;
  }

  return escapar(marca?.nombre ?? "PichangaFlow");
}

/** Correo con la marca: tablas y estilos en línea, porque así lo exigen los clientes de correo. */
export function htmlConMarca({ asunto, texto, enlace, textoBoton = "Continuar", marca }: Correo): string {
  const color = escapar(marca?.color ?? COLOR_MARCA);
  const boton = enlace
    ? `<tr><td style="padding:8px 32px 32px">
         <a href="${escapar(enlace)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px">${escapar(textoBoton)}</a>
         <p style="margin:16px 0 0;font-size:12px;color:${COLOR_SUAVE}">Si el botón no funciona, copia este enlace:<br>${escapar(enlace)}</p>
       </td></tr>`
    : "";

  return `<!doctype html>
<html lang="es">
  <body style="margin:0;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:${COLOR_TEXTO}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden">
          <tr><td style="background:${color};padding:20px 32px;color:#ffffff;font-size:20px;font-weight:700">${cabecera(marca)}</td></tr>
          <tr><td style="padding:32px 32px 8px">
            <h1 style="margin:0 0 12px;font-size:20px">${escapar(asunto)}</h1>
            <p style="margin:0;font-size:15px;line-height:1.6">${escapar(texto)}</p>
          </td></tr>
          ${boton}
        </table>
        <p style="margin:16px 0 0;font-size:12px;color:${COLOR_SUAVE}">${escapar(firma(marca))}</p>
      </td></tr>
    </table>
  </body>
</html>`;
}
