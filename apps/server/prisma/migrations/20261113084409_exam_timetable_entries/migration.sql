-- CreateEnum
CREATE TYPE "ExamSession" AS ENUM ('FORENOON', 'AFTERNOON');

-- CreateTable
CREATE TABLE "exam_timetable_entries" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "qpCode" TEXT NOT NULL DEFAULT '',
    "examDate" DATE,
    "session" "ExamSession",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_timetable_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exam_timetable_entries_cycleId_examDate_idx" ON "exam_timetable_entries"("cycleId", "examDate");

-- CreateIndex
CREATE UNIQUE INDEX "exam_timetable_entries_cycleId_subjectId_key" ON "exam_timetable_entries"("cycleId", "subjectId");

-- AddForeignKey
ALTER TABLE "exam_timetable_entries" ADD CONSTRAINT "exam_timetable_entries_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_timetable_entries" ADD CONSTRAINT "exam_timetable_entries_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
