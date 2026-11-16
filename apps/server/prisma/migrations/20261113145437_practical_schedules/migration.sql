-- CreateTable
CREATE TABLE "practical_schedules" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "batchYear" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT '',
    "examDate" DATE NOT NULL,
    "session" "ExamSession" NOT NULL,
    "fromTime" TEXT NOT NULL DEFAULT '',
    "toTime" TEXT NOT NULL DEFAULT '',
    "venue" TEXT NOT NULL DEFAULT '',
    "regFrom" TEXT NOT NULL DEFAULT '',
    "regTo" TEXT NOT NULL DEFAULT '',
    "internalExaminerId" INTEGER,
    "externalExaminerId" INTEGER,
    "strength" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practical_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "practical_schedules_cycleId_examDate_idx" ON "practical_schedules"("cycleId", "examDate");

-- CreateIndex
CREATE INDEX "practical_schedules_subjectId_idx" ON "practical_schedules"("subjectId");

-- AddForeignKey
ALTER TABLE "practical_schedules" ADD CONSTRAINT "practical_schedules_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_schedules" ADD CONSTRAINT "practical_schedules_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_schedules" ADD CONSTRAINT "practical_schedules_internalExaminerId_fkey" FOREIGN KEY ("internalExaminerId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_schedules" ADD CONSTRAINT "practical_schedules_externalExaminerId_fkey" FOREIGN KEY ("externalExaminerId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
