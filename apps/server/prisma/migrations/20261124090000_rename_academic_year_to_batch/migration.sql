-- The "academic year" of programme details, subjects and students is called the batch. Columns are renamed in place,
-- so no data changes; the indexes keep to Prisma's naming for the new column names.
ALTER TABLE "programme_versions" RENAME COLUMN "academicYear" TO "batch";
ALTER TABLE "subjects" RENAME COLUMN "academicYear" TO "batch";
ALTER TABLE "students" RENAME COLUMN "academicYear" TO "batch";

ALTER INDEX "programme_versions_programmeId_academicYear_key" RENAME TO "programme_versions_programmeId_batch_key";
ALTER INDEX "subjects_academicYear_branchId_code_key" RENAME TO "subjects_batch_branchId_code_key";
ALTER INDEX "subjects_branchId_academicYear_semesterNo_idx" RENAME TO "subjects_branchId_batch_semesterNo_idx";
ALTER INDEX "students_branchId_academicYear_idx" RENAME TO "students_branchId_batch_idx";
