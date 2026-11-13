-- AlterTable
ALTER TABLE "exam_halls" ADD COLUMN     "damagedSeats" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
