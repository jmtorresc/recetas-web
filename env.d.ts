/// <reference types="vite/client" />

interface RecetasRuntimeConfig {
  /** Origen de la API, p. ej. https://recetas.jamonete.com */
  apiUrl: string
  /** client_id de OAuth de la web (público, sin secreto) */
  clientId: string
}

interface Window {
  __RECETAS_CONFIG__?: RecetasRuntimeConfig
  /** Lo añade el service worker a /config.js cuando no llega al servidor */
  __RECETAS_OFFLINE__?: boolean
}
