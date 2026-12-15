CREATE TABLE IF NOT EXISTS "CotizacionCorrelativoReserva" (
    "id" SERIAL NOT NULL,
    "numero" INTEGER NOT NULL,
    "numeroCotizacion" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CotizacionCorrelativoReserva_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CotizacionCorrelativoReserva_numero_key" ON "CotizacionCorrelativoReserva"("numero");
CREATE UNIQUE INDEX IF NOT EXISTS "CotizacionCorrelativoReserva_numeroCotizacion_key" ON "CotizacionCorrelativoReserva"("numeroCotizacion");
CREATE UNIQUE INDEX IF NOT EXISTS "CotizacionCorrelativoReserva_token_key" ON "CotizacionCorrelativoReserva"("token");
CREATE INDEX IF NOT EXISTS "CotizacionCorrelativoReserva_expiresAt_idx" ON "CotizacionCorrelativoReserva"("expiresAt");
