-- AlterEnum
-- Garantiza que 'RECIBIDA_PARCIAL' exista en "EstadoAgenda" al desplegar sobre dumps donde la migración 20261214010000 quedó marcada como resuelta sin ejecutar pasos.
ALTER TYPE "EstadoAgenda" ADD VALUE IF NOT EXISTS 'RECIBIDA_PARCIAL';
