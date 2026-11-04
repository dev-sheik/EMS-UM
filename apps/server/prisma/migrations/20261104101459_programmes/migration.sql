-- CreateEnum
CREATE TYPE "ProgrammeKind" AS ENUM ('LEVEL', 'CATEGORY', 'BRANCH');

-- CreateTable
CREATE TABLE "programmes" (
    "id" SERIAL NOT NULL,
    "parentId" INTEGER,
    "kind" "ProgrammeKind" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "years" INTEGER,
    "semesters" INTEGER,
    "needPartNumber" BOOLEAN NOT NULL DEFAULT false,
    "fees" JSONB,
    "valuation" JSONB,
    "termCaptions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programmes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "programmes_parentId_idx" ON "programmes"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "programmes_parentId_code_key" ON "programmes"("parentId", "code");

-- AddForeignKey
ALTER TABLE "programmes" ADD CONSTRAINT "programmes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
