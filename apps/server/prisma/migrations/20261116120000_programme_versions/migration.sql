-- Programmes, categories and branches become one record each; what changes by academic year moves to programme_versions.

CREATE TABLE "programme_versions" (
    "id" SERIAL NOT NULL,
    "programmeId" INTEGER NOT NULL,
    "academicYear" INTEGER NOT NULL,
    "years" INTEGER,
    "semesters" INTEGER,
    "needPartNumber" BOOLEAN NOT NULL DEFAULT false,
    "fees" JSONB,
    "valuation" JSONB,
    "termCaptions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "programme_versions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "programme_versions_programmeId_academicYear_key" ON "programme_versions"("programmeId", "academicYear");
ALTER TABLE "programme_versions" ADD CONSTRAINT "programme_versions_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The record each copy stands for: the earliest copy with the same kind and the same level / category / branch codes.
CREATE TEMP TABLE "prog_canon" AS
SELECT p."id" AS "id",
       (SELECT c."id"
          FROM "programmes" c
          LEFT JOIN "programmes" cp ON cp."id" = c."parentId"
          LEFT JOIN "programmes" cl ON cl."id" = cp."parentId"
         WHERE c."kind" = p."kind" AND c."code" = p."code"
           AND cp."code" IS NOT DISTINCT FROM pp."code"
           AND cl."code" IS NOT DISTINCT FROM pl."code"
         ORDER BY c."academicYear", c."id"
         LIMIT 1) AS "canon"
  FROM "programmes" p
  LEFT JOIN "programmes" pp ON pp."id" = p."parentId"
  LEFT JOIN "programmes" pl ON pl."id" = pp."parentId";

-- Every copy becomes a version of the record it stands for.
INSERT INTO "programme_versions" ("programmeId", "academicYear", "years", "semesters", "needPartNumber", "fees", "valuation", "termCaptions", "updatedAt")
SELECT m."canon", p."academicYear", p."years", p."semesters", p."needPartNumber", p."fees", p."valuation", p."termCaptions", CURRENT_TIMESTAMP
  FROM "programmes" p JOIN "prog_canon" m ON m."id" = p."id"
ON CONFLICT ("programmeId", "academicYear") DO NOTHING;

-- Records that stay hang under the record their parent stands for.
UPDATE "programmes" p SET "parentId" = pc."canon"
  FROM "prog_canon" pc
 WHERE pc."id" = p."parentId" AND pc."canon" <> p."parentId"
   AND p."id" IN (SELECT "canon" FROM "prog_canon");

-- A subject that exists on two copies with the same year and code is a duplicate: drop the one on the later copy
-- (stops with a message when it is already in use).
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT s."id", s."code" FROM "subjects" s JOIN "prog_canon" m ON m."id" = s."branchId"
     WHERE m."canon" <> m."id"
       AND EXISTS (SELECT 1 FROM "subjects" o WHERE o."branchId" = m."canon" AND o."academicYear" = s."academicYear" AND o."code" = s."code")
  LOOP
    BEGIN
      DELETE FROM "subjects" WHERE "id" = r."id";
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE EXCEPTION 'Cannot merge branch copies: subject % (%) exists on two copies and is already in use. Resolve it and run the migration again.', r."id", r."code";
    END;
  END LOOP;
END $$;

-- Records move to the record their copy stands for.
UPDATE "subjects" s SET "branchId" = m."canon" FROM "prog_canon" m WHERE s."branchId" = m."id" AND m."canon" <> m."id";
UPDATE "students" s SET "branchId" = m."canon" FROM "prog_canon" m WHERE s."branchId" = m."id" AND m."canon" <> m."id";
UPDATE "student_movements" s SET "fromBranchId" = m."canon" FROM "prog_canon" m WHERE s."fromBranchId" = m."id" AND m."canon" <> m."id";
UPDATE "student_movements" s SET "toBranchId" = m."canon" FROM "prog_canon" m WHERE s."toBranchId" = m."id" AND m."canon" <> m."id";
UPDATE "nominal_rolls" s SET "branchId" = m."canon" FROM "prog_canon" m WHERE s."branchId" = m."id" AND m."canon" <> m."id";
UPDATE "internal_tests" s SET "levelId" = m."canon" FROM "prog_canon" m WHERE s."levelId" = m."id" AND m."canon" <> m."id";
UPDATE "moderation_runs" s SET "levelId" = m."canon" FROM "prog_canon" m WHERE s."levelId" = m."id" AND m."canon" <> m."id";

-- The extra copies go: branches first, then categories, then levels.
DELETE FROM "programmes" WHERE "kind" = 'BRANCH' AND "id" IN (SELECT "id" FROM "prog_canon" WHERE "canon" <> "id");
DELETE FROM "programmes" WHERE "kind" = 'CATEGORY' AND "id" IN (SELECT "id" FROM "prog_canon" WHERE "canon" <> "id");
DELETE FROM "programmes" WHERE "kind" = 'LEVEL' AND "id" IN (SELECT "id" FROM "prog_canon" WHERE "canon" <> "id");
DROP TABLE "prog_canon";

-- What moved to versions leaves the programme.
DROP INDEX "programmes_parentId_code_academicYear_key";
ALTER TABLE "programmes" DROP COLUMN "academicYear", DROP COLUMN "years", DROP COLUMN "semesters", DROP COLUMN "needPartNumber", DROP COLUMN "fees", DROP COLUMN "valuation", DROP COLUMN "termCaptions";
CREATE UNIQUE INDEX "programmes_parentId_code_key" ON "programmes"("parentId", "code");
