-- CreateEnum
CREATE TYPE "SubstitutionStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateTable
CREATE TABLE "student_subject_changes" (
    "id" SERIAL NOT NULL,
    "studentId" INTEGER NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "semesterNo" INTEGER NOT NULL,
    "actualSubjectId" INTEGER NOT NULL,
    "changedSubjectId" INTEGER NOT NULL,
    "status" "SubstitutionStatus" NOT NULL DEFAULT 'ACTIVE',
    "remarks" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" INTEGER,

    CONSTRAINT "student_subject_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "student_subject_changes_cycleId_idx" ON "student_subject_changes"("cycleId");

-- CreateIndex
CREATE UNIQUE INDEX "student_subject_changes_studentId_cycleId_actualSubjectId_key" ON "student_subject_changes"("studentId", "cycleId", "actualSubjectId");

-- AddForeignKey
ALTER TABLE "student_subject_changes" ADD CONSTRAINT "student_subject_changes_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_subject_changes" ADD CONSTRAINT "student_subject_changes_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_subject_changes" ADD CONSTRAINT "student_subject_changes_actualSubjectId_fkey" FOREIGN KEY ("actualSubjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_subject_changes" ADD CONSTRAINT "student_subject_changes_changedSubjectId_fkey" FOREIGN KEY ("changedSubjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
