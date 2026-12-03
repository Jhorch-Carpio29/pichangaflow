/**
 * Llama a `fetch` sin ligarlo a otro objeto. Los Workers rechazan `this.fetch(...)`
 * con "Illegal invocation", aunque en Node funcione.
 */
export const pedirPorRed: typeof fetch = (entrada, opciones) => fetch(entrada, opciones);
