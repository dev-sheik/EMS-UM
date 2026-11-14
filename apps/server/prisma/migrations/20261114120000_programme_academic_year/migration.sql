-- AlterTable: existing records are set to academic year 2025
ALTER TABLE "programmes" ADD COLUMN "academicYear" INTEGER NOT NULL DEFAULT 2025;
