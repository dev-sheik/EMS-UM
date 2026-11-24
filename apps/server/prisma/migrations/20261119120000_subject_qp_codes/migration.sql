-- CreateTable
CREATE TABLE "subject_qp_codes" (
    "id" SERIAL NOT NULL,
    "subjectCode" TEXT NOT NULL,
    "qpCode" TEXT NOT NULL,
    "qpKey" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subject_qp_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subject_qp_codes_subjectCode_key" ON "subject_qp_codes"("subjectCode");

-- CreateIndex
CREATE UNIQUE INDEX "subject_qp_codes_qpKey_key" ON "subject_qp_codes"("qpKey");
