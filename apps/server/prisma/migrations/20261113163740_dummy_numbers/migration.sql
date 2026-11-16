-- CreateTable
CREATE TABLE "dummy_numbers" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "qpCode" TEXT NOT NULL,
    "studentId" INTEGER NOT NULL,
    "dummyNo" INTEGER NOT NULL,
    "bookRefNo" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,

    CONSTRAINT "dummy_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dummy_numbers_cycleId_qpCode_studentId_key" ON "dummy_numbers"("cycleId", "qpCode", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "dummy_numbers_cycleId_dummyNo_key" ON "dummy_numbers"("cycleId", "dummyNo");

-- AddForeignKey
ALTER TABLE "dummy_numbers" ADD CONSTRAINT "dummy_numbers_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dummy_numbers" ADD CONSTRAINT "dummy_numbers_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
