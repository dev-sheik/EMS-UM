-- CreateTable
CREATE TABLE "exam_attendance" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "qpCode" TEXT NOT NULL,
    "studentId" INTEGER NOT NULL,
    "present" BOOLEAN NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "markedById" INTEGER,

    CONSTRAINT "exam_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_attendance_cycleId_qpCode_studentId_key" ON "exam_attendance"("cycleId", "qpCode", "studentId");

-- AddForeignKey
ALTER TABLE "exam_attendance" ADD CONSTRAINT "exam_attendance_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attendance" ADD CONSTRAINT "exam_attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
