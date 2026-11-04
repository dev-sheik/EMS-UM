-- CreateTable
CREATE TABLE "boards" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "boards_name_key" ON "boards"("name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- AlterTable
ALTER TABLE "subjects" ADD COLUMN "boardId" INTEGER,
ADD COLUMN "departmentId" INTEGER;

-- Keep any board / department text already entered on subjects: move it into the new lists.
INSERT INTO "boards" ("name") SELECT DISTINCT btrim("board") FROM "subjects" WHERE btrim("board") <> '';
INSERT INTO "departments" ("name") SELECT DISTINCT btrim("department") FROM "subjects" WHERE btrim("department") <> '';
UPDATE "subjects" s SET "boardId" = b."id" FROM "boards" b WHERE b."name" = btrim(s."board");
UPDATE "subjects" s SET "departmentId" = d."id" FROM "departments" d WHERE d."name" = btrim(s."department");

-- AlterTable
ALTER TABLE "subjects" DROP COLUMN "board",
DROP COLUMN "department";

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "boards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
