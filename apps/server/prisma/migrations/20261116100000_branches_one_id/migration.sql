-- A branch created again for a new academic year is the same branch: records belong to one branch id
-- (the earliest copy of the same level, category and branch codes). Move records that sit on a later copy.
CREATE TEMP TABLE "branch_canon" AS
SELECT b."id" AS "id",
       (SELECT c."id"
          FROM "programmes" c
          JOIN "programmes" cp ON cp."id" = c."parentId"
          JOIN "programmes" cl ON cl."id" = cp."parentId"
         WHERE c."kind" = 'BRANCH' AND c."code" = b."code" AND cp."code" = bp."code" AND cl."code" = bl."code"
         ORDER BY c."academicYear", c."id"
         LIMIT 1) AS "canon"
  FROM "programmes" b
  JOIN "programmes" bp ON bp."id" = b."parentId"
  JOIN "programmes" bl ON bl."id" = bp."parentId"
 WHERE b."kind" = 'BRANCH';

-- Subjects: skipped when the branch already has a subject with the same year and code
UPDATE "subjects" s SET "branchId" = m."canon"
  FROM "branch_canon" m
 WHERE s."branchId" = m."id" AND m."canon" <> m."id"
   AND NOT EXISTS (SELECT 1 FROM "subjects" o WHERE o."branchId" = m."canon" AND o."academicYear" = s."academicYear" AND o."code" = s."code");

UPDATE "students" s SET "branchId" = m."canon" FROM "branch_canon" m WHERE s."branchId" = m."id" AND m."canon" <> m."id";
UPDATE "student_movements" s SET "fromBranchId" = m."canon" FROM "branch_canon" m WHERE s."fromBranchId" = m."id" AND m."canon" <> m."id";
UPDATE "student_movements" s SET "toBranchId" = m."canon" FROM "branch_canon" m WHERE s."toBranchId" = m."id" AND m."canon" <> m."id";

UPDATE "nominal_rolls" r SET "branchId" = m."canon"
  FROM "branch_canon" m
 WHERE r."branchId" = m."id" AND m."canon" <> m."id"
   AND NOT EXISTS (SELECT 1 FROM "nominal_rolls" o WHERE o."branchId" = m."canon" AND o."cycleId" = r."cycleId" AND o."batchYear" = r."batchYear");

DROP TABLE "branch_canon";
