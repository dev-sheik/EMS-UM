-- CreateEnum
CREATE TYPE "QpUsage" AS ENUM ('USED', 'NOT_USED');

-- CreateEnum
CREATE TYPE "ExaminerMode" AS ENUM ('THEORY', 'PRACTICAL', 'COMBINED');

-- CreateTable
CREATE TABLE "qp_setting_offers" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "qpCode" TEXT NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "setName" TEXT NOT NULL DEFAULT 'A',
    "setterId" INTEGER NOT NULL,
    "refNo" TEXT NOT NULL,
    "letterDate" DATE NOT NULL,
    "expectedDate" DATE,
    "maxMarks" INTEGER,
    "setCount" INTEGER NOT NULL DEFAULT 1,
    "schemeCount" INTEGER NOT NULL DEFAULT 1,
    "translation" BOOLEAN NOT NULL DEFAULT false,
    "receivedDate" DATE,
    "usage" "QpUsage",
    "remarks" TEXT NOT NULL DEFAULT '',
    "reusedFromId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qp_setting_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "examiner_appointments" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "mode" "ExaminerMode" NOT NULL DEFAULT 'THEORY',
    "examinerId" INTEGER NOT NULL,
    "refNo" TEXT NOT NULL,
    "letterDate" DATE,
    "valuationDate" DATE,
    "scripts" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "examiner_appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "qp_setting_offers_subjectId_idx" ON "qp_setting_offers"("subjectId");

-- CreateIndex
CREATE INDEX "qp_setting_offers_setterId_idx" ON "qp_setting_offers"("setterId");

-- CreateIndex
CREATE UNIQUE INDEX "qp_setting_offers_cycleId_qpCode_setName_key" ON "qp_setting_offers"("cycleId", "qpCode", "setName");

-- CreateIndex
CREATE UNIQUE INDEX "qp_setting_offers_cycleId_refNo_key" ON "qp_setting_offers"("cycleId", "refNo");

-- CreateIndex
CREATE UNIQUE INDEX "examiner_appointments_cycleId_subjectId_examinerId_key" ON "examiner_appointments"("cycleId", "subjectId", "examinerId");

-- CreateIndex
CREATE UNIQUE INDEX "examiner_appointments_cycleId_refNo_key" ON "examiner_appointments"("cycleId", "refNo");

-- AddForeignKey
ALTER TABLE "qp_setting_offers" ADD CONSTRAINT "qp_setting_offers_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qp_setting_offers" ADD CONSTRAINT "qp_setting_offers_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qp_setting_offers" ADD CONSTRAINT "qp_setting_offers_setterId_fkey" FOREIGN KEY ("setterId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qp_setting_offers" ADD CONSTRAINT "qp_setting_offers_reusedFromId_fkey" FOREIGN KEY ("reusedFromId") REFERENCES "qp_setting_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "examiner_appointments" ADD CONSTRAINT "examiner_appointments_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "examiner_appointments" ADD CONSTRAINT "examiner_appointments_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "examiner_appointments" ADD CONSTRAINT "examiner_appointments_examinerId_fkey" FOREIGN KEY ("examinerId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
