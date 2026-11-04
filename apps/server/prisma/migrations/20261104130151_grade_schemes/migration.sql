-- CreateTable
CREATE TABLE "non_letter_grade_classes" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "isPass" BOOLEAN NOT NULL DEFAULT false,
    "isReappear" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "non_letter_grade_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semester_grade_schemes" (
    "id" SERIAL NOT NULL,
    "effectiveFrom" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "semester_grade_schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semester_grade_bands" (
    "id" SERIAL NOT NULL,
    "schemeId" INTEGER NOT NULL,
    "marksFrom" DECIMAL(6,2) NOT NULL,
    "marksTo" DECIMAL(6,2) NOT NULL,
    "classification" TEXT NOT NULL DEFAULT '',
    "grade" TEXT NOT NULL,
    "gradePoint" DECIMAL(4,1) NOT NULL,

    CONSTRAINT "semester_grade_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_classification_schemes" (
    "id" SERIAL NOT NULL,
    "effectiveFrom" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "final_classification_schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_classification_bands" (
    "id" SERIAL NOT NULL,
    "schemeId" INTEGER NOT NULL,
    "cgpaFrom" DECIMAL(4,2) NOT NULL,
    "cgpaTo" DECIMAL(4,2) NOT NULL,
    "grade" TEXT NOT NULL,
    "firstAttemptClassification" TEXT NOT NULL DEFAULT '',
    "arrearClassification" TEXT NOT NULL DEFAULT '',
    "rejoinClassification" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "final_classification_bands_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "non_letter_grade_classes_code_key" ON "non_letter_grade_classes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "semester_grade_schemes_effectiveFrom_key" ON "semester_grade_schemes"("effectiveFrom");

-- CreateIndex
CREATE INDEX "semester_grade_bands_schemeId_idx" ON "semester_grade_bands"("schemeId");

-- CreateIndex
CREATE UNIQUE INDEX "final_classification_schemes_effectiveFrom_key" ON "final_classification_schemes"("effectiveFrom");

-- CreateIndex
CREATE INDEX "final_classification_bands_schemeId_idx" ON "final_classification_bands"("schemeId");

-- AddForeignKey
ALTER TABLE "semester_grade_bands" ADD CONSTRAINT "semester_grade_bands_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "semester_grade_schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "final_classification_bands" ADD CONSTRAINT "final_classification_bands_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "final_classification_schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
