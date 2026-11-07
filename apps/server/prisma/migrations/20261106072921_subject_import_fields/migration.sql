-- AlterTable
ALTER TABLE "subjects" ADD COLUMN     "ignoreInSemester" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "valuationMode" INTEGER NOT NULL DEFAULT 1;
