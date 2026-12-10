-- CreateIndex
CREATE INDEX IF NOT EXISTS "Cliente_estado_idx" ON "Cliente"("estado");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Cliente_razonSocial_idx" ON "Cliente"("razonSocial");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Cliente_nombreCliente_idx" ON "Cliente"("nombreCliente");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Cliente_fechaCreacion_idx" ON "Cliente"("fechaCreacion");
