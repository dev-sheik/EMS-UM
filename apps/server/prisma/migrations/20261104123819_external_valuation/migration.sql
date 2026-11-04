-- AlterTable
ALTER TABLE "subjects" ADD COLUMN     "externalValuationMax" INTEGER,
ADD COLUMN     "onlineExamMax" INTEGER NOT NULL DEFAULT 0;
