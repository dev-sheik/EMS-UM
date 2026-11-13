-- CreateTable
CREATE TABLE "duty_allotments" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "rateId" INTEGER NOT NULL,
    "staffId" INTEGER NOT NULL,
    "examDate" DATE NOT NULL,
    "session" "ExamSession" NOT NULL,
    "hallId" INTEGER,
    "subjectId" INTEGER,
    "quantity" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "duty_allotments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "duty_allotments_cycleId_examDate_idx" ON "duty_allotments"("cycleId", "examDate");

-- CreateIndex
CREATE UNIQUE INDEX "duty_allotments_cycleId_staffId_examDate_session_key" ON "duty_allotments"("cycleId", "staffId", "examDate", "session");

-- AddForeignKey
ALTER TABLE "duty_allotments" ADD CONSTRAINT "duty_allotments_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duty_allotments" ADD CONSTRAINT "duty_allotments_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "remuneration_rates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duty_allotments" ADD CONSTRAINT "duty_allotments_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duty_allotments" ADD CONSTRAINT "duty_allotments_hallId_fkey" FOREIGN KEY ("hallId") REFERENCES "exam_halls"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duty_allotments" ADD CONSTRAINT "duty_allotments_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
