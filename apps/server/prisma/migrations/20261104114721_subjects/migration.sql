-- CreateEnum
CREATE TYPE "SubjectType" AS ENUM ('COMMON', 'OPTIONAL');

-- CreateEnum
CREATE TYPE "SubjectCategory" AS ENUM ('THEORY', 'PRACTICAL', 'THEORY_CUM_PRACTICAL', 'INTERNSHIP', 'PROJECT_VIVA', 'EXTENSION');

-- CreateEnum
CREATE TYPE "ReattemptRule" AS ENUM ('EVERY_SEMESTER', 'RESPECTIVE_ODD_EVEN');

-- CreateTable
CREATE TABLE "subjects" (
    "id" SERIAL NOT NULL,
    "academicYear" INTEGER NOT NULL,
    "branchId" INTEGER NOT NULL,
    "semesterNo" INTEGER NOT NULL,
    "partNo" INTEGER,
    "serialNo" INTEGER,
    "paperNo" TEXT NOT NULL DEFAULT '',
    "code" TEXT NOT NULL,
    "aliasName" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "subjectType" "SubjectType" NOT NULL DEFAULT 'COMMON',
    "regulation" TEXT NOT NULL DEFAULT '',
    "category" "SubjectCategory" NOT NULL DEFAULT 'THEORY',
    "prescribedHours" INTEGER,
    "labExperiments" INTEGER,
    "components" TEXT[],
    "internalMax" INTEGER,
    "internalMin" INTEGER,
    "externalMax" INTEGER,
    "externalMin" INTEGER,
    "totalMax" INTEGER,
    "totalMin" INTEGER,
    "lectureHours" DOUBLE PRECISION,
    "tutorialHours" DOUBLE PRECISION,
    "practicalHours" DOUBLE PRECISION,
    "credits" DOUBLE PRECISION,
    "examFee" DECIMAL(12,2),
    "arrearFee" DECIMAL(12,2),
    "reattempt" "ReattemptRule" NOT NULL DEFAULT 'EVERY_SEMESTER',
    "board" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "subjects_branchId_academicYear_semesterNo_idx" ON "subjects"("branchId", "academicYear", "semesterNo");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_academicYear_branchId_code_key" ON "subjects"("academicYear", "branchId", "code");

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
