-- CreateEnum
CREATE TYPE "InternalMarkStatus" AS ENUM ('MARK', 'ABSENT', 'SHORTAGE');

-- CreateTable
CREATE TABLE "internal_marks" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "status" "InternalMarkStatus" NOT NULL DEFAULT 'MARK',
    "mark" DECIMAL(6,2),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" INTEGER,

    CONSTRAINT "internal_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "internal_marks_cycleId_studentId_subjectId_key" ON "internal_marks"("cycleId", "studentId", "subjectId");

-- AddForeignKey
ALTER TABLE "internal_marks" ADD CONSTRAINT "internal_marks_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_marks" ADD CONSTRAINT "internal_marks_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_marks" ADD CONSTRAINT "internal_marks_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
