-- CreateTable
CREATE TABLE "part_one_options" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "part_one_options_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "part_one_options_name_key" ON "part_one_options"("name");

-- AlterTable
ALTER TABLE "students" ADD COLUMN "partISelectedId" INTEGER;

-- Keep any "Part I selected" text already entered on students: move it into the new list.
INSERT INTO "part_one_options" ("name") SELECT DISTINCT btrim("partISelected") FROM "students" WHERE btrim("partISelected") <> '';
UPDATE "students" s SET "partISelectedId" = o."id" FROM "part_one_options" o WHERE o."name" = btrim(s."partISelected");

-- AlterTable
ALTER TABLE "students" DROP COLUMN "partISelected";

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_partISelectedId_fkey" FOREIGN KEY ("partISelectedId") REFERENCES "part_one_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
