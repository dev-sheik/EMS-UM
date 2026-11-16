-- CreateTable
CREATE TABLE "internal_test_attendance" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "testId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "present" BOOLEAN NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "markedById" INTEGER,

    CONSTRAINT "internal_test_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "internal_test_attendance_cycleId_testId_subjectId_studentId_key" ON "internal_test_attendance"("cycleId", "testId", "subjectId", "studentId");

-- AddForeignKey
ALTER TABLE "internal_test_attendance" ADD CONSTRAINT "internal_test_attendance_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_test_attendance" ADD CONSTRAINT "internal_test_attendance_testId_fkey" FOREIGN KEY ("testId") REFERENCES "internal_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_test_attendance" ADD CONSTRAINT "internal_test_attendance_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_test_attendance" ADD CONSTRAINT "internal_test_attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
