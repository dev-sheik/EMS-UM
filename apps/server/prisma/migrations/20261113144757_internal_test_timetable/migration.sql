-- CreateTable
CREATE TABLE "internal_test_timetable_entries" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "testId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "examDate" DATE,
    "session" "ExamSession",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "internal_test_timetable_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "internal_test_timetable_entries_cycleId_testId_examDate_idx" ON "internal_test_timetable_entries"("cycleId", "testId", "examDate");

-- CreateIndex
CREATE UNIQUE INDEX "internal_test_timetable_entries_cycleId_testId_subjectId_key" ON "internal_test_timetable_entries"("cycleId", "testId", "subjectId");

-- AddForeignKey
ALTER TABLE "internal_test_timetable_entries" ADD CONSTRAINT "internal_test_timetable_entries_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_test_timetable_entries" ADD CONSTRAINT "internal_test_timetable_entries_testId_fkey" FOREIGN KEY ("testId") REFERENCES "internal_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_test_timetable_entries" ADD CONSTRAINT "internal_test_timetable_entries_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
