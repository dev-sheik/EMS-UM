-- CreateTable
CREATE TABLE "subject_outcomes" (
    "id" SERIAL NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "coNo" INTEGER NOT NULL,
    "poMapping" TEXT NOT NULL DEFAULT '',
    "btLevel" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "subject_outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subject_outcomes_subjectId_coNo_key" ON "subject_outcomes"("subjectId", "coNo");

-- AddForeignKey
ALTER TABLE "subject_outcomes" ADD CONSTRAINT "subject_outcomes_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
