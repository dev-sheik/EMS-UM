-- CreateTable
CREATE TABLE "grade_sheet_issues" (
    "id" SERIAL NOT NULL,
    "studentId" INTEGER NOT NULL,
    "serialNo" TEXT NOT NULL,
    "folioNo" TEXT NOT NULL DEFAULT '',
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "copyOfId" INTEGER,
    "cgpa" DECIMAL(5,3) NOT NULL,
    "credits" DECIMAL(7,2) NOT NULL,
    "printedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "printedById" INTEGER,

    CONSTRAINT "grade_sheet_issues_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "grade_sheet_issues_serialNo_key" ON "grade_sheet_issues"("serialNo");

-- CreateIndex
CREATE INDEX "grade_sheet_issues_studentId_idx" ON "grade_sheet_issues"("studentId");

-- AddForeignKey
ALTER TABLE "grade_sheet_issues" ADD CONSTRAINT "grade_sheet_issues_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grade_sheet_issues" ADD CONSTRAINT "grade_sheet_issues_copyOfId_fkey" FOREIGN KEY ("copyOfId") REFERENCES "grade_sheet_issues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
