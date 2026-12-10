export const CLAVE_TEMA = "pf_tema";

/** Corre en <head> antes de pintar: aplica el tema guardado o, la primera vez, el del sistema. */
export const SCRIPT_TEMA = `try{var t=localStorage.getItem("${CLAVE_TEMA}");if(t==="oscuro"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("oscuro")}catch(e){}`;
