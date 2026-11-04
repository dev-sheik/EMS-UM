-- CreateTable
CREATE TABLE "result_publications" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedOn" DATE,
    "updatedById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "result_publications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "result_publications_cycleId_key" ON "result_publications"("cycleId");

-- AddForeignKey
ALTER TABLE "result_publications" ADD CONSTRAINT "result_publications_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "exam_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
