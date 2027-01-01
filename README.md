# Coquus · Web

Aplicación web de Coquus: Vue 3, Vuetify 4 (Material 3), Pinia, vue-router y vue-i18n, en español e inglés. Habla con la API y entra con OAuth 2 (Authorization Code + PKCE).

Coquus es un recetario para una casa: las recetas con sus ingredientes, pasos y fotos, para consultarlas y cocinar con ellas. Tiene tres aplicaciones, las tres software libre: [Android](https://github.com/jmtorresc/recetas-android), [GNOME](https://github.com/jmtorresc/recetas-desktop) y [web](https://github.com/jmtorresc/recetas-web). Todas se conectan a un servidor de Coquus, cuyo código no es público.

## Repositorios

Este es uno de los cuatro repositorios de Coquus: el del servidor (`recetas-server`: API, despliegue y documentación, no público) y uno por aplicación. Para desarrollar, este se clona dentro del repositorio del servidor con el nombre `Web`, junto a `Desktop` y `Android`. Las rutas `docs/…`, `Api/…`, `marca/…` y `./comprobar` que aparecen en este documento y en los comentarios del código se refieren a esa disposición: son del servidor. Los cambios de esta aplicación se confirman y se suben aquí; la despliega el servidor, que la construye desde su clon.

## Desarrollo

`docker compose up -d`, en el repositorio del servidor, la sirve en http://localhost:5174 con recarga al guardar. La primera vez tarda un poco más, porque instala las dependencias.

También funciona fuera de Docker con Node 24 o posterior. Con el servicio `web` parado, porque los dos usan el mismo puerto:

```bash
npm ci --ignore-scripts && npm run dev
```

La configuración no va dentro de la compilación: el servidor la entrega en `/config.js`, y así la misma vale para cualquier dirección.

| Variable | Qué es | En desarrollo |
|---|---|---|
| `RECETAS_API_URL` | dirección de la API, sin `/api/v1` | `http://localhost:8001` |
| `RECETAS_CLIENT_ID` | el cliente OAuth de la web | el que crea `recetas:oauth-clients` |

La API solo acepta la web en su `WEB_APP_URL`. Si cambias el puerto, cámbialo también allí y ejecuta `php artisan recetas:oauth-clients`.

### Órdenes

| Orden | Qué hace |
|---|---|
| `npm run check` | todas las comprobaciones de abajo, avisos de seguridad y que los tipos de la API estén al día |
| `npm run lint` | ESLint, con las reglas que usan los tipos |
| `npm run format` | da formato con Prettier |
| `npm run type-check` | tipos, también en las plantillas |
| `npm run test:unit` | pruebas unitarias y de componentes (Vitest) |
| `npm run test:e2e` | pruebas en un navegador (Playwright), sobre la web compilada |
| `npm run api:types` | regenera `src/api/schema.d.ts` desde el contrato de la API |

Las pruebas de navegador usan una API simulada (`e2e/api.ts`), así que no necesitan base de datos ni cuentas. Incluyen la accesibilidad (WCAG 2.2 AA, con axe) en claro, en oscuro y en móvil. Necesitan los navegadores de Playwright: `./comprobar web`, en la raíz, usa la imagen que los trae y las pasa contra la imagen de producción.

## Organización

| Carpeta | Contenido |
|---|---|
| `src/api` | Cliente HTTP, errores, caché de peticiones, lo que se guarda para leer sin conexión y tipos del contrato. |
| `src/features` | Una carpeta por funcionalidad, con sus pantallas, componentes y almacén: `auth`, `recipes`, `organize` y `errors`. |
| `src/layout` | El armazón: barra superior, menú lateral, menú de la cuenta y barra inferior del móvil. |
| `src/components` | Piezas que usan varias funcionalidades. |
| `src/stores` | Estado común: avisos, conexión, preferencias y catálogos. |
| `src/plugins` | Vuetify con el tema, e idiomas. |
| `src/lib` | Utilidades de la web y del navegador. |
| `src/testing` | Lo que comparten las pruebas de componentes: `render()` los monta como en la web. |
| `src/locales` | Textos en español y en inglés. |

## Cómo funciona

**Sesión.** Los tokens están solo en memoria. Al recargar, la web pide otros en silencio (`prompt=none`) con la sesión que el navegador tiene abierta en la API, y sin sesión enseña la bienvenida. El de renovación vale una sola vez, así que nunca hay dos renovaciones a la vez. Si falla la red, la sesión se conserva; si el servidor la rechaza, un aviso permite volver a entrar sin perder dónde se estaba.

**Datos.** `load()` pide un recurso y guarda su estado (`data`, `loading`, `error`). Lo que ya se veía sigue en pantalla mientras se actualiza y también si falla.

**Listado.** La búsqueda, la categoría, la etiqueta, las favoritas, el orden y la página están en la dirección, de modo que cada vista se puede enlazar y se puede volver atrás. Inicio y el recetario son la misma pantalla: al buscar, el buscador sube y deja sitio a las recetas.

**Ficha.** Las raciones elegidas y lo que se va marcando se guardan en el navegador medio día, y se descartan si la receta cambia (`progress.ts`). Una línea de ingrediente solo se reescribe para otras raciones si el resultado es seguro (`scale.ts`, con las reglas de `docs/modelo-datos.md`). El modo cocina es la misma pantalla con `?paso=` en la dirección: con «atrás» se cierra, y al recargar se sigue por donde iba. Mientras está abierto, la pantalla no se apaga. Las fotos se amplían igual, con `?foto=`.

**Editor.** Cada ingrediente se escribe tal cual («200 g de harina») y la API lo entiende al salir de la línea (`POST /ingredients/parse`): debajo se ve la cantidad, la unidad y el ingrediente, que se pueden corregir sin tocar el texto. Los grupos son una fila más de la lista, y cada línea pertenece al último que tiene encima (`form.ts`). Se pueden pegar listas enteras. Lo que se escribe queda en el navegador por si la pestaña se cierra (`draft.ts`). Si otra persona ha cambiado la receta mientras tanto, se pregunta antes de guardar encima. Al crear una receta el identificador lo elige la web, así que repetir un guardado que falló a medias no la duplica.

**Favoritas, valoración y notas.** Son de cada cuenta. Marcar, valorar o apuntar que se ha cocinado se ve al momento en todas las copias de la receta, y se envía después: los cambios de una misma receta, de uno en uno (`note()` en `store.ts`). Al terminar queda lo que diga la API, así que si algo falla vuelve a como estaba y se avisa. Una receta que deja de ser favorita sigue a la vista en su sección hasta que se sale de ella, por si ha sido sin querer.

**Organizar el recetario.** Quien administra tiene en el menú de la cuenta la gestión de las categorías, las etiquetas y las fuentes (`/organizar`): añadirlas, cambiarlas y eliminarlas, y poner las categorías en otro orden, arrastrándolas, con las flechas o desde el menú de cada una. Al ordenar solo se envían las que cambian de sitio, y varios cambios seguidos, uno detrás de otro. Antes de eliminar se dice a cuántas recetas afecta. Cada cambio llega al momento al menú, al recetario y a las recetas guardadas para leer sin conexión (`organize/store.ts`). Hace falta conexión.

**Fotos.** Se suben al elegirlas o al soltarlas en el editor, de una en una (`uploads.ts`), y pasan a ser de la receta al guardarla; guardar espera a las que falten. La API las devuelve en tres tamaños y el navegador elige el suyo (`photos.ts`). Si una no llega, se ve la portada dibujada.

**Tema.** Es la paleta Blueberry, con los mismos tonos que las pantallas de acceso de la API, en claro y en oscuro. Una receta sin foto lleva el color y el icono de su categoría y unos aros que se dibujan a partir de su identificador: siempre los mismos para la misma receta.

**Instalada.** La web se puede instalar en el teléfono o en el ordenador: desde el menú de la cuenta donde el navegador lo ofrece (Chrome, Edge), y en un iPhone con «Añadir a pantalla de inicio». El service worker (`src/sw.js`) guarda los ficheros de la web, para abrirla antes y para que arranque sin conexión.

**Sin conexión.** Cada receta que se abre queda guardada en el navegador con sus fotos, hasta 300, y la próxima vez se ve al momento mientras llega la del servidor. Sin red se pueden leer, buscar, filtrar y cocinar, pero no cambiar: lo que necesita al servidor no se ofrece, y un aviso lo explica. Una red que no contesta cuenta como no tenerla: al abrir la web se esperan 4 segundos.

- Si la web ya estaba abierta, al volver la conexión sigue sola. Si se abrió sin ella hay que recuperar la sesión, que vuelve a cargar la página: se hace sola en los listados y se ofrece con un botón a quien está leyendo una receta.
- **Lo guardado dura lo que la sesión.** Se borra al cerrarla y cuando el servidor dice que ya no la hay, también si se cierra desde otro dispositivo. Sin marcar «Recordarme» al entrar, la sesión acaba a las dos horas sin usarla, y al volver a la web con conexión se empieza de cero.
- El navegador puede borrarlo si le falta sitio. Safari lo hace a los siete días sin entrar, salvo que la web esté instalada.

**Versión nueva.** Una pestaña puede pasar días abierta: como mucho una vez por hora mira si se ha publicado otra versión y, si la hay, ofrece actualizar. No interrumpe a quien escribe o cocina (`newVersion.ts`).

## Rendimiento

Medido con Lighthouse 13 en diciembre de 2026, con la web compilada, la compresión de producción, la API local y una cuenta con 235 recetas. Las otras tres notas (accesibilidad, buenas prácticas y SEO) son 100 en todas las pantallas.

| Pantalla | Móvil | Contenido visible en móvil (LCP) | Escritorio |
|---|---|---|---|
| Bienvenida | 100 | 0,9 s | 100 |
| Inicio | 100 | 1,8 s | 100 |
| Recetario | 98 | 1,6 s | 100 |
| Ficha | 99 | 1,6 s | 100 |

La nota de móvil simula un teléfono modesto con una red lenta, y puede variar hasta ocho puntos de una medida a otra; las del recetario y la ficha son la mediana de cuatro. Al comparar dos versiones hay que repetir las medidas con el equipo desocupado. Con el service worker, Lighthouse cuenta además un tiempo de bloqueo (TBT) que la página no tiene: medido por el propio navegador es igual con él y sin él.

Recuperar la sesión cuesta un viaje a la API en cada carga completa; es el precio de no guardar los tokens en el navegador. Estas medidas son de antes de guardar las recetas para leerlas sin conexión.

## Producción

El [`Dockerfile`](Dockerfile) compila la web y la sirve con nginx, sin root y en el puerto 8080. La misma imagen vale para cualquier servidor: la dirección de la API llega al arrancar, en `RECETAS_API_URL`.

En [`docker/`](docker) están la configuración de nginx y las cabeceras de seguridad. La CSP no admite scripts ni estilos en línea; los del tema de Vuetify llevan un nonce que cambia en cada petición. Para cargar algo de otro dominio hay que añadirlo ahí.

Cada compilación lleva su propia versión del service worker. Al publicar otra, el navegador descarga en segundo plano solo los ficheros que cambian, y entra al recargar. Las pestañas abiertas siguen con la suya, que se conserva hasta la siguiente versión.

## Publicar un cambio

1. `./comprobar web`, en el repositorio del servidor. Si cambia el contrato de la API, antes `npm run api:types`.
2. Commit y subida, en este repositorio:

```bash
git commit -am "…"
git push origin main
```

3. Despliegue, desde el repositorio del servidor. Si el cambio usa algo nuevo de la API, el servidor se sube antes y los dos van en el mismo despliegue (`docs/despliegue.md`, «Desplegar una versión»):

```bash
ssh jamonete.com "www/recetas/deploy/desplegar.sh $(git rev-parse origin/main) $(git -C Web rev-parse origin/main)"
```
