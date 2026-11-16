-- CreateEnum
CREATE TYPE "ModerationRunStatus" AS ENUM ('APPLIED', 'REVERSED');

-- AlterTable
ALTER TABLE "external_marks" ADD COLUMN     "moderationRunId" INTEGER;

-- CreateTable
CREATE TABLE "moderation_runs" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "batchYear" INTEGER NOT NULL,
    "levelId" INTEGER NOT NULL,
    "semesterNo" INTEGER NOT NULL,
    "maxPerSemester" INTEGER NOT NULL,
    "maxPerSubject" INTEGER,
    "status" "ModerationRunStatus" NOT NULL DEFAULT 'APPLIED',
    "studentsCount" INTEGER NOT NULL,
    "marksGiven" DECIMAL(8,2) NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appliedById" INTEGER,
    "reversedAt" TIMESTAMP(3),
    "reversedById" INTEGER,

    CONSTRAINT "moderation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_runs_cycleId_batchYear_levelId_semesterNo_idx" ON "moderation_runs"("cycleId", "batchYear", "levelId", "semesterNo");

-- AddForeignKey
ALTER TABLE "external_marks" ADD CONSTRAINT "external_marks_moderationRunId_fkey" FOREIGN KEY ("moderationRunId") REFERENCES "moderation_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_runs" ADD CONSTRAINT "moderation_runs_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_runs" ADD CONSTRAINT "moderation_runs_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
