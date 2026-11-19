-- CreateTable
CREATE TABLE "exam_branch_start_dates" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "branchId" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,

    CONSTRAINT "exam_branch_start_dates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_branch_start_dates_cycleId_branchId_key" ON "exam_branch_start_dates"("cycleId", "branchId");

-- AddForeignKey
ALTER TABLE "exam_branch_start_dates" ADD CONSTRAINT "exam_branch_start_dates_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_branch_start_dates" ADD CONSTRAINT "exam_branch_start_dates_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
