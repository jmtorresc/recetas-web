# Web de Coquus: se compila con Node y la sirve nginx sin privilegios.
# La misma imagen vale para cualquier servidor: RECETAS_API_URL y RECETAS_CLIENT_ID llegan al arrancar.

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm run build

FROM nginx:1.31-alpine AS prod

# Parches de Alpine que la imagen base aún no trae
RUN apk upgrade --no-cache

# Escucha en el 8080 y solo escribe en /tmp y en la configuración que genera al arrancar
RUN set -eux; \
    rm /etc/nginx/conf.d/default.conf; \
    sed -i 's#^pid .*#pid /tmp/nginx.pid;#; s#^user .*##' /etc/nginx/nginx.conf; \
    sed -i 's#http {#http {\n    server_tokens off;\n    client_body_temp_path /tmp/client_body;\n    proxy_temp_path /tmp/proxy;\n    fastcgi_temp_path /tmp/fastcgi;\n    uwsgi_temp_path /tmp/uwsgi;\n    scgi_temp_path /tmp/scgi;#' /etc/nginx/nginx.conf; \
    chown nginx:nginx /etc/nginx/conf.d

COPY docker/recetas.conf.template /etc/nginx/templates/default.conf.template
COPY docker/cabeceras.conf /etc/nginx/snippets/cabeceras.conf
COPY --from=build /app/dist /usr/share/nginx/html

ENV RECETAS_API_URL=http://localhost:8001 \
    RECETAS_CLIENT_ID=01a2a400-0000-7000-8000-00000000a001 \
    NGINX_ENVSUBST_FILTER=^RECETAS_

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=6 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
