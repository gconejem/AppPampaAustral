# Sincronización SIGUE

La sincronización lee `lbotmae` y `lbresult` mediante un usuario MariaDB/MySQL de solo lectura y el conector nativo de MariaDB. No expone SIGUE ni modifica sus tablas.

## Variables de entorno

```env
SIGUE_DB_HOST=192.168.1.145
SIGUE_DB_PORT=3306
SIGUE_DB_NAME=pampa_erp
SIGUE_DB_USER=lectura
SIGUE_DB_PASSWORD=
SIGUE_DB_DRIVER=mysql-cli
SIGUE_DB_MASTER_TABLE=LBOTMAE
SIGUE_DB_RESULT_TABLE=LBRESULT
SIGUE_SYNC_ENABLED=false
SIGUE_SYNC_WINDOW_DAYS=30
SIGUE_SYNC_SCHEDULE_TIME=18:30
SIGUE_SYNC_TIMEZONE=America/Santiago
SIGUE_SYNC_WORK_ID=
```

La contraseña debe configurarse directamente en el servidor y no incluirse en Git.

## Despliegue

1. Aplicar las migraciones Prisma.
2. Configurar las variables anteriores.
3. Para una prueba acotada, definir `SIGUE_SYNC_WORK_ID` con el número de obra y ejecutar `npm run sync:sigue:dry-run`.
4. Revisar conteos y cuarentena.
5. Ejecutar una vez `npm run sync:sigue`.
6. Dejar `SIGUE_SYNC_WORK_ID` vacío para sincronizar todas las obras.
7. Activar el programador:
   `pm2 start npm --name sigue-sync -- run sync:sigue:scheduler`
8. En producción nueva, establecer `SIGUE_SYNC_ENABLED=true`.

El programador ejecuta una sola sincronización diaria a las `18:30`, hora de Chile.

## Seguridad y operación

- El usuario MySQL debe tener únicamente `SELECT`.
- `SIGUE_SYNC_ENABLED=false` conserva el proceso sin leer SIGUE.
- El scheduler usa una sola instancia. La base también mantiene un bloqueo para evitar ejecuciones simultáneas.
- Las ejecuciones quedan registradas en `LabSyncRun`.
- Los registros sin obra o maestro quedan en `LabSyncQuarantine`.
- Al finalizar cada ejecución, el log incluye un resumen `SUMMARY` con duración, cambios y cuarentena agrupada por motivo.
- No se actualiza un checkpoint si la ejecución falla.

## Cambio de servidor

El código no depende del servidor actual. Al migrar:

1. Restaurar PostgreSQL en el servidor nuevo.
2. Aplicar migraciones.
3. Repetir el dry-run.
4. Desactivar el scheduler anterior.
5. Activar `SIGUE_SYNC_ENABLED=true` únicamente en el servidor nuevo.
