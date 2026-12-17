ALTER TABLE "ReferenciaDensidad"
ADD COLUMN "source" TEXT NOT NULL DEFAULT 'LEGACY',
ADD COLUMN "sourceKey" TEXT;

CREATE UNIQUE INDEX "ReferenciaDensidad_source_sourceKey_key"
ON "ReferenciaDensidad"("source", "sourceKey");

CREATE TABLE "LabSyncCheckpoint" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "windowFrom" TIMESTAMP(3),
    "lastMasterCode" TEXT,
    "lastMasterSyncedAt" TIMESTAMP(3),
    "lastResultSyncedAt" TIMESTAMP(3),
    "lockToken" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabSyncCheckpoint_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LabSyncCheckpoint_source_key" ON "LabSyncCheckpoint"("source");

CREATE TABLE "LabSyncRun" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "windowFrom" TIMESTAMP(3),
    "mastersRead" INTEGER NOT NULL DEFAULT 0,
    "mastersCreated" INTEGER NOT NULL DEFAULT 0,
    "mastersUpdated" INTEGER NOT NULL DEFAULT 0,
    "resultsRead" INTEGER NOT NULL DEFAULT 0,
    "resultsCreated" INTEGER NOT NULL DEFAULT 0,
    "resultsUpdated" INTEGER NOT NULL DEFAULT 0,
    "quarantined" INTEGER NOT NULL DEFAULT 0,
    "unchanged" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "LabSyncRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LabSyncRun_source_startedAt_idx" ON "LabSyncRun"("source", "startedAt");
CREATE INDEX "LabSyncRun_status_idx" ON "LabSyncRun"("status");

CREATE TABLE "LabSyncQuarantine" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabSyncQuarantine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LabSyncQuarantine_source_entity_sourceKey_key"
ON "LabSyncQuarantine"("source", "entity", "sourceKey");
CREATE INDEX "LabSyncQuarantine_resolvedAt_idx" ON "LabSyncQuarantine"("resolvedAt");
