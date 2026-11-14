-- The same code may exist once per academic year
DROP INDEX "programmes_parentId_code_key";
CREATE UNIQUE INDEX "programmes_parentId_code_academicYear_key" ON "programmes"("parentId", "code", "academicYear");
