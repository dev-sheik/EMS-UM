-- CreateEnum
CREATE TYPE "SeatingKind" AS ENUM ('END_SEMESTER', 'INTERNAL_TEST');

-- CreateEnum
CREATE TYPE "SeatingPattern" AS ENUM ('FIT', 'AB_AB', 'AB_BA', 'AA_BB');

-- CreateEnum
CREATE TYPE "SeatingArrangement" AS ENUM ('NONE', 'BRANCH', 'SECTION', 'GENDER');

-- CreateEnum
CREATE TYPE "HallFillOrder" AS ENUM ('AS_SELECTED', 'NAME', 'CAPACITY');

-- CreateTable
CREATE TABLE "seating_plans" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "kind" "SeatingKind" NOT NULL,
    "testId" INTEGER,
    "testKey" INTEGER NOT NULL DEFAULT 0,
    "examDate" DATE NOT NULL,
    "session" "ExamSession" NOT NULL,
    "pattern" "SeatingPattern" NOT NULL DEFAULT 'FIT',
    "arrangement" "SeatingArrangement" NOT NULL DEFAULT 'NONE',
    "hallOrder" "HallFillOrder" NOT NULL DEFAULT 'AS_SELECTED',
    "paperOrder" JSONB NOT NULL DEFAULT '[]',
    "lockedAt" TIMESTAMP(3),
    "lockedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seating_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seating_plan_halls" (
    "planId" INTEGER NOT NULL,
    "hallId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "seating_plan_halls_pkey" PRIMARY KEY ("planId","hallId")
);

-- CreateTable
CREATE TABLE "seating_allotments" (
    "id" SERIAL NOT NULL,
    "planId" INTEGER NOT NULL,
    "hallId" INTEGER NOT NULL,
    "row" INTEGER NOT NULL,
    "column" INTEGER NOT NULL,
    "seatNo" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "paperKey" TEXT NOT NULL,

    CONSTRAINT "seating_allotments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "seating_plans_cycleId_kind_testKey_examDate_session_key" ON "seating_plans"("cycleId", "kind", "testKey", "examDate", "session");

-- CreateIndex
CREATE UNIQUE INDEX "seating_allotments_planId_studentId_key" ON "seating_allotments"("planId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "seating_allotments_planId_hallId_row_column_key" ON "seating_allotments"("planId", "hallId", "row", "column");

-- AddForeignKey
ALTER TABLE "seating_plans" ADD CONSTRAINT "seating_plans_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_plans" ADD CONSTRAINT "seating_plans_testId_fkey" FOREIGN KEY ("testId") REFERENCES "internal_tests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_plan_halls" ADD CONSTRAINT "seating_plan_halls_planId_fkey" FOREIGN KEY ("planId") REFERENCES "seating_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_plan_halls" ADD CONSTRAINT "seating_plan_halls_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "exam_halls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_allotments" ADD CONSTRAINT "seating_allotments_planId_fkey" FOREIGN KEY ("planId") REFERENCES "seating_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_allotments" ADD CONSTRAINT "seating_allotments_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "exam_halls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_allotments" ADD CONSTRAINT "seating_allotments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
