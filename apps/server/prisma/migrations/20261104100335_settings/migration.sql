-- CreateEnum
CREATE TYPE "Semester" AS ENUM ('ODD', 'EVEN');

-- CreateEnum
CREATE TYPE "ExamTerm" AS ENUM ('END_SEMESTER', 'SUPPLEMENTARY');

-- CreateEnum
CREATE TYPE "RateUnit" AS ENUM ('DAY', 'PER_SCRIPT', 'PER_BATCH', 'PER_SCHEME', 'PER_PAPER', 'FIXED');

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "exam_cycles" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" "Semester" NOT NULL,
    "term" "ExamTerm" NOT NULL,
    "name" TEXT NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "remuneration_rates" (
    "id" SERIAL NOT NULL,
    "dutyKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "unit" "RateUnit" NOT NULL,
    "claimHalfDay" DECIMAL(12,2),
    "claimFullDay" DECIMAL(12,2),
    "claimPerUnit" DECIMAL(12,2),
    "daLocal" DECIMAL(12,2),
    "daOutstation" DECIMAL(12,2),
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "remuneration_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_cycles_year_semester_term_key" ON "exam_cycles"("year", "semester", "term");

-- CreateIndex
CREATE UNIQUE INDEX "remuneration_rates_dutyKey_key" ON "remuneration_rates"("dutyKey");
