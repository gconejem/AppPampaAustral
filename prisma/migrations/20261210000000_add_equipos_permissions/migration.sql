-- Insertar los 4 permisos del módulo Equipos de forma idempotente
INSERT INTO "Permission" ("id", "name", "assignedTo", "categoria", "descripcion", "createdDate", "updatedAt")
VALUES
  ('perm_equipos_read_20261210', 'equipos.read', ARRAY[]::TEXT[], 'Equipos', 'Ver equipos y calibraciones', NOW(), NOW()),
  ('perm_equipos_create_20261210', 'equipos.create', ARRAY[]::TEXT[], 'Equipos', 'Crear equipos y calibraciones', NOW(), NOW()),
  ('perm_equipos_update_20261210', 'equipos.update', ARRAY[]::TEXT[], 'Equipos', 'Editar y asignar equipos y calibraciones', NOW(), NOW()),
  ('perm_equipos_delete_20261210', 'equipos.delete', ARRAY[]::TEXT[], 'Equipos', 'Eliminar equipos y calibraciones', NOW(), NOW())
ON CONFLICT ("name") DO NOTHING;

-- Asignar permisos de Equipos a los roles existentes de forma idempotente
INSERT INTO "RolPermiso" ("rolId", "permissionId", "createdAt", "updatedAt")
SELECT r."id", p."id", NOW(), NOW()
FROM "Rol" r
JOIN "Permission" p ON p."name" IN ('equipos.read', 'equipos.create', 'equipos.update', 'equipos.delete')
WHERE r."nombre" IN ('Administrador', 'Mantenedor')
ON CONFLICT ("rolId", "permissionId") DO NOTHING;

INSERT INTO "RolPermiso" ("rolId", "permissionId", "createdAt", "updatedAt")
SELECT r."id", p."id", NOW(), NOW()
FROM "Rol" r
JOIN "Permission" p ON p."name" IN ('equipos.read', 'equipos.update')
WHERE r."nombre" = 'Supervisor'
ON CONFLICT ("rolId", "permissionId") DO NOTHING;

INSERT INTO "RolPermiso" ("rolId", "permissionId", "createdAt", "updatedAt")
SELECT r."id", p."id", NOW(), NOW()
FROM "Rol" r
JOIN "Permission" p ON p."name" = 'equipos.read'
WHERE r."nombre" IN ('Laboratorista', 'E. de Ruta')
ON CONFLICT ("rolId", "permissionId") DO NOTHING;
