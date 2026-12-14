-- AlterEnum
ALTER TYPE "TipoReceta" ADD VALUE 'ORDEN_ESTUDIOS';

-- AlterTable
ALTER TABLE "items_receta" ADD COLUMN "estudio" TEXT;

-- AlterTable
ALTER TABLE "plantillas_receta" ADD COLUMN "estudio" TEXT;
