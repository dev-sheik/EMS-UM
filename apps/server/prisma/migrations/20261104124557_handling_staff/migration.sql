-- CreateTable
CREATE TABLE "staff" (
    "id" SERIAL NOT NULL,
    "loginId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "departmentId" INTEGER,
    "userId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_staff" (
    "id" SERIAL NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "staffId" INTEGER NOT NULL,
    "section" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "subject_staff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_loginId_key" ON "staff"("loginId");

-- CreateIndex
CREATE UNIQUE INDEX "staff_userId_key" ON "staff"("userId");

-- CreateIndex
CREATE INDEX "subject_staff_staffId_idx" ON "subject_staff"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "subject_staff_subjectId_staffId_section_key" ON "subject_staff"("subjectId", "staffId", "section");

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_staff" ADD CONSTRAINT "subject_staff_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_staff" ADD CONSTRAINT "subject_staff_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
