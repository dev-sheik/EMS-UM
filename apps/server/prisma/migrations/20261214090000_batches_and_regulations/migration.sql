-- Batches and regulations become lists of their own (Setup → Entity Setting).
CREATE TABLE "batches" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "batches_year_key" ON "batches"("year");

CREATE TABLE "regulations" (
    "id" SERIAL NOT NULL,
    "year" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "regulations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "regulations_year_key" ON "regulations"("year");

-- Start both lists with what is already in use, so no dropdown comes up empty after the upgrade.
INSERT INTO "batches" ("year")
SELECT DISTINCT y FROM (
    SELECT "batch" AS y FROM "programme_versions"
    UNION SELECT "batch" FROM "subjects"
    UNION SELECT "batch" FROM "students"
) AS used
WHERE y BETWEEN 2000 AND 2100
ON CONFLICT DO NOTHING;

INSERT INTO "regulations" ("year")
SELECT DISTINCT y FROM (
    SELECT COALESCE("regulationYear", "batch") AS y FROM "programme_versions"
    UNION SELECT CAST(trim("regulation") AS INTEGER) FROM "subjects" WHERE trim("regulation") ~ '^[0-9]{4}$'
    UNION SELECT CAST(trim("regulation") AS INTEGER) FROM "students" WHERE trim("regulation") ~ '^[0-9]{4}$'
) AS used
WHERE y BETWEEN 2000 AND 2100
ON CONFLICT DO NOTHING;
