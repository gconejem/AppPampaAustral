-- CreateIndex
CREATE INDEX IF NOT EXISTS "Obra_estadoObra_idx" ON "Obra"("estadoObra");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Obra_rut_idx" ON "Obra"("rut");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Obra_numeroObra_idx" ON "Obra"("numeroObra");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Obra_estadoObra_rut_idx" ON "Obra"("estadoObra", "rut");
