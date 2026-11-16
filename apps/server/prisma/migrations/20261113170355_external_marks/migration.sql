-- CreateEnum
CREATE TYPE "ExternalMarkStatus" AS ENUM ('MARK', 'ABSENT', 'WITHHELD');

-- CreateTable
CREATE TABLE "external_marks" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "status" "ExternalMarkStatus" NOT NULL DEFAULT 'MARK',
    "mark" DECIMAL(6,2),
    "moderationMarks" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" INTEGER,

    CONSTRAINT "external_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "external_marks_cycleId_studentId_subjectId_key" ON "external_marks"("cycleId", "studentId", "subjectId");

-- AddForeignKey
ALTER TABLE "external_marks" ADD CONSTRAINT "external_marks_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_marks" ADD CONSTRAINT "external_marks_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_marks" ADD CONSTRAINT "external_marks_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
