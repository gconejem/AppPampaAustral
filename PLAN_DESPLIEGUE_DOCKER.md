# Plan de Despliegue en Producción con Docker — AppPampaAustral

## 1. Especificaciones del Servidor

| Parámetro | Valor |
| :--- | :--- |
| **Sistema Operativo** | Ubuntu Server 26.04.1 LTS (64 bits) |
| **Hostname** | `srv-linux` |
| **Usuario administrador** | `adminlinux` |
| **Dirección IP fija** | `192.168.1.147` |
| **Máscara de red** | `255.255.255.0` (`/24`) |
| **Puerta de enlace** | `192.168.1.1` |
| **DNS** | `8.8.8.8` / `8.8.4.4` |
| **Interfaz de red** | `eno1` |
| **Puerto SSH** | `22` |

---

## 2. Arquitectura Docker Propuesta

Todos los servicios operan en una red interna aislada (`pampa_net`). Solo el proxy inverso expone puertos hacia la red local:

1. **`db` (PostgreSQL 17):** Base de datos con volumen persistente (`pg_data`), healthcheck y `TZ=America/Santiago`. Puerto `5432` **no expuesto** al exterior.
2. **`app` (Next.js 14 `standalone`):** Puerto interno `3001`, imagen `node:20-bookworm-slim` con Chromium del sistema para generación de PDFs vía Puppeteer (cotizaciones, OT, agenda, obras e informes de densidad), `openssl`, `tzdata` y `shm_size: 1gb`.
3. **`caddy` (Reverse Proxy con HTTPS automático):** Escucha en `80`, `443` y `3001` (`3001:80`) y reenvía a `app:3001`, con timeouts extendidos (`180s`) para generación de PDFs.
   - Red local (LAN): `http://192.168.1.147` (puerto `80`) y `http://192.168.1.147:3001`.
   - Salida a internet temporal (MikroTik): `wan:3002 -> MikroTik -> 192.168.1.147:3001`.
   - Dominio público futuro: al asignar el dominio en `SITE_ADDRESS` (con `80` y `443` publicados), Caddy gestiona certificados Let's Encrypt automáticamente.
4. **`sigue-sync` (Opcional):** Misma imagen de `app` ejecutando `npm run sync:sigue:scheduler` contra la BD MariaDB de SIGUE (`192.168.1.145:3306`), según `SIGUE_SYNC.md`.

---

## 3. Fases de Ejecución

### Fase 1: Preparación base y seguridad del servidor

- [x] **1.1 Actualizar el sistema e instalar utilidades base**
  ```bash
  sudo apt update && sudo apt full-upgrade -y
  sudo apt install -y git curl ca-certificates gnupg ufw fail2ban
  ```

- [x] **1.2 Configurar zona horaria de Chile y verificar NTP**
  ```bash
  sudo timedatectl set-timezone America/Santiago
  timedatectl
  ```
  Confirmar `Time zone: America/Santiago` y `System clock synchronized: yes`.

- [x] **1.3 Verificar red estática (`eno1`) y conectividad**
  ```bash
  ip addr show eno1
  ip route
  ping -c 3 8.8.8.8
  ping -c 3 google.com
  # Opcional si se usará SIGUE:
  ping -c 3 192.168.1.145
  ```

- [x] **1.4 Configurar Firewall (UFW)**
  > Permitir `22/tcp` **antes** de habilitar UFW para no cortar la sesión SSH.
  ```bash
  sudo ufw default deny incoming
  sudo ufw default allow outgoing
  sudo ufw allow 22/tcp
  sudo ufw allow 80/tcp
  sudo ufw allow 443/tcp
  sudo ufw allow 3001/tcp # Reenvío externo desde MikroTik (wan:3002 -> 192.168.1.147:3001)
  sudo ufw enable
  sudo ufw status verbose
  ```

- [x] **1.5 Activar `fail2ban` y hardening básico de SSH**
  ```bash
  sudo systemctl enable --now fail2ban
  sudo systemctl status fail2ban --no-pager

  echo "PermitRootLogin no" | sudo tee /etc/ssh/sshd_config.d/99-hardening.conf
  sudo sshd -t && sudo systemctl reload ssh
  ```
  *(Solo desactivar login por contraseña después de configurar y probar acceso con llave SSH).*

- [x] **1.6 Crear estructura de directorios**
  ```bash
  sudo mkdir -p /opt/pampa-austral/backups
  sudo chown -R adminlinux:adminlinux /opt/pampa-austral
  ls -ld /opt/pampa-austral /opt/pampa-austral/backups
  ```

- [x] **1.7 Verificar si requiere reinicio**
  ```bash
  if [ -f /var/run/reboot-required ]; then echo "Requiere reinicio"; else echo "No requiere reinicio"; fi
  ```
  Si lo requiere, ejecutar `sudo reboot`.

---

### Fase 2: Instalación de Docker Engine y Docker Compose v2

- [x] Instalar Docker Engine y Compose v2 desde el repositorio oficial de Docker para Ubuntu (`docker-ce`, `docker-ce-cli`, `containerd.io`, `docker-compose-plugin`).
- [x] Agregar `adminlinux` al grupo `docker` (`sudo usermod -aG docker adminlinux`) y reiniciar sesión SSH.
- [x] Habilitar servicio al arranque (`sudo systemctl enable docker`).
- [x] Configurar rotación de logs en `/etc/docker/daemon.json` (`json-file`, `max-size: 20m`, `max-file: 5`) y reiniciar `docker`.
- [x] Verificar con `docker --version` y `docker compose version`.

---

### Fase 3: Dockerización del repositorio AppPampaAustral

- [x] Crear `.dockerignore` (excluir `node_modules`, `.next`, `.git`, `.env`, `backups`, temporales).
- [x] Crear `Dockerfile` multi-stage (`deps` → `builder` → `runner`):
  - `deps`/`builder`: `npm ci` (ejecuta `postinstall` → `build:icons`), `npx prisma generate`, `npm run build` (`output: 'standalone'` ya configurado en `next.config.mjs`).
  - `runner`: `node:20-bookworm-slim` con `chromium`, fuentes (`fonts-liberation`, `fonts-dejavu-core`), `openssl`, `ca-certificates`, `tzdata`, usuario no-root `nextjs`, `TZ=America/Santiago`, `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`, `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`.
- [x] Revisar las 7 rutas API que usan `puppeteer.launch(...)` para asegurar que pasen `--no-sandbox` y respeten `PUPPETEER_EXECUTABLE_PATH`.
- [x] Crear `docker-compose.yml` con servicios `db`, `app` (`shm_size: 1gb`), `caddy` y `sigue-sync` (profile opcional).
- [x] Crear `caddy/Caddyfile` con proxy a `app:3001`, compresión y timeouts de `180s` (listo para HTTPS automático vía `SITE_ADDRESS`).
- [x] Crear `.env.production.example` documentando variables de BD, NextAuth (`NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `AUTH_TRUST_HOST=true`), correo (`GMAIL_*`, `EMAIL_FROM_*`, `VISIT_COMPLETION_EMAIL_RECIPIENT`) y SIGUE (`SIGUE_*`).

---

### Fase 4: Transferencia, configuración y despliegue inicial

- [x] Clonar el repositorio en `/opt/pampa-austral`.
- [x] Crear `/opt/pampa-austral/.env` con secretos reales (`openssl rand -base64 32` para `NEXTAUTH_SECRET`) y permisos `chmod 600 .env`.
- [x] Levantar solo PostgreSQL: `docker compose up -d db`.
- [x] Inicializar la base de datos:
  - **Migración desde servidor anterior:** restaurar respaldo `pg_dump` en `db` y ejecutar `docker compose run --rm app npx prisma migrate deploy`.
  - **Instalación limpia:** ejecutar `npx prisma migrate deploy` y `npm run prisma:seed`.
- [x] Construir y levantar toda la pila: `docker compose up -d --build`.

---

### Fase 5: Pruebas de Humo (Smoke Tests)

- [x] Acceso web en `http://192.168.1.147` (o dominio configurado) y login/logout con NextAuth.
- [x] Generación de PDFs con Puppeteer (Cotización, OT e Informe de Densidad).
- [x] Creación de visita en Agenda verificando zona horaria `America/Santiago`.
- [ ] Envío de correo SMTP/Gmail.
- [ ] *(Si aplica SIGUE)* Ejecutar `sync:sigue:test-connection` y `sync:sigue:dry-run` antes de habilitar `SIGUE_SYNC_ENABLED=true`.
- [ ] Activar el worker únicamente en el servidor definitivo con `docker compose --profile sigue up -d --build` y validar `pampa-sigue-sync` en estado `running`.

---

### Fase 6: Operación, Backups y Actualizaciones

- [x] Configurar `cron` diario en `srv-linux` (`0 3 * * * bash /opt/pampa-austral/AppPampaAustral/scripts/backup-db.sh >> /opt/pampa-austral/backups/backup.log 2>&1`) para ejecutar `pg_dump` comprimido hacia `/opt/pampa-austral/backups` con retención de 30 días.
- [x] **Script automático de despliegue (`scripts/deploy.sh`):**
  Para descargar cambios y desplegar una nueva versión en un solo comando:
  ```bash
  cd /opt/pampa-austral/AppPampaAustral
  bash scripts/deploy.sh
  # O indicando una rama específica:
  bash scripts/deploy.sh main
  ```
  El script ejecuta automáticamente en orden (deteniéndose ante cualquier error):
  1. Backup de PostgreSQL (`scripts/backup-db.sh`).
  2. `git pull --ff-only origin <rama>`.
  3. `docker compose build app`.
  4. `docker compose run --rm app prisma migrate deploy`.
  5. `docker compose up -d`.
  6. Limpieza de imágenes antiguas sin uso (`docker image prune -f`) y verificación de `docker compose ps` + logs.
- [x] Si SIGUE está habilitado, incluir el perfil en cada actualización:
  1. `docker compose --profile sigue up -d --build`
  2. `docker compose logs --tail=100 sigue-sync`
- [x] Revisión periódica de estado (`docker compose ps`, `docker stats`, `df -h`).
