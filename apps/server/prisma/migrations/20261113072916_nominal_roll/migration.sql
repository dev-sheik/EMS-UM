-- CreateEnum
CREATE TYPE "RegistrationKind" AS ENUM ('REGULAR', 'ARREAR', 'IMPROVEMENT');

-- CreateEnum
CREATE TYPE "RegistrationOrigin" AS ENUM ('AUTO', 'MANUAL');

-- CreateTable
CREATE TABLE "nominal_rolls" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "batchYear" INTEGER NOT NULL,
    "branchId" INTEGER NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "generatedById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "nominal_rolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nominal_roll_students" (
    "id" SERIAL NOT NULL,
    "rollId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "semesterNo" INTEGER NOT NULL,

    CONSTRAINT "nominal_roll_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nominal_roll_subjects" (
    "id" SERIAL NOT NULL,
    "rollStudentId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "kind" "RegistrationKind" NOT NULL DEFAULT 'REGULAR',
    "origin" "RegistrationOrigin" NOT NULL DEFAULT 'AUTO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nominal_roll_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "nominal_rolls_cycleId_batchYear_branchId_key" ON "nominal_rolls"("cycleId", "batchYear", "branchId");

-- CreateIndex
CREATE INDEX "nominal_roll_students_studentId_idx" ON "nominal_roll_students"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "nominal_roll_students_rollId_studentId_key" ON "nominal_roll_students"("rollId", "studentId");

-- CreateIndex
CREATE INDEX "nominal_roll_subjects_subjectId_idx" ON "nominal_roll_subjects"("subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "nominal_roll_subjects_rollStudentId_subjectId_key" ON "nominal_roll_subjects"("rollStudentId", "subjectId");

-- AddForeignKey
ALTER TABLE "nominal_rolls" ADD CONSTRAINT "nominal_rolls_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominal_rolls" ADD CONSTRAINT "nominal_rolls_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominal_roll_students" ADD CONSTRAINT "nominal_roll_students_rollId_fkey" FOREIGN KEY ("rollId") REFERENCES "nominal_rolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominal_roll_students" ADD CONSTRAINT "nominal_roll_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominal_roll_subjects" ADD CONSTRAINT "nominal_roll_subjects_rollStudentId_fkey" FOREIGN KEY ("rollStudentId") REFERENCES "nominal_roll_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nominal_roll_subjects" ADD CONSTRAINT "nominal_roll_subjects_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
