-- CreateEnum
CREATE TYPE "NumberingOrder" AS ENUM ('VERTICAL', 'HORIZONTAL');

-- CreateEnum
CREATE TYPE "SeatDirection" AS ENUM ('STRAIGHT', 'CURVED');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('TRANSFER', 'REJOIN');

-- CreateTable
CREATE TABLE "exam_halls" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "columnCount" INTEGER NOT NULL,
    "numberingOrder" "NumberingOrder" NOT NULL DEFAULT 'VERTICAL',
    "direction" "SeatDirection" NOT NULL DEFAULT 'STRAIGHT',
    "occupants" INTEGER NOT NULL,

    CONSTRAINT "exam_halls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "nature" TEXT NOT NULL,
    "isFullDay" BOOLEAN NOT NULL DEFAULT true,
    "periods" INTEGER[],

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internal_tests" (
    "id" SERIAL NOT NULL,
    "levelId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hasMark" BOOLEAN NOT NULL DEFAULT true,
    "hasTqa" BOOLEAN NOT NULL DEFAULT false,
    "hasAttendance" BOOLEAN NOT NULL DEFAULT false,
    "theoryTestMax" INTEGER,
    "theoryTqaMax" INTEGER,
    "theoryHoursMark" INTEGER,
    "practicalTestMax" INTEGER,
    "practicalTqaMax" INTEGER,
    "practicalHoursMark" INTEGER,
    "projectTestMax" INTEGER,
    "projectTqaMax" INTEGER,
    "projectHoursMark" INTEGER,
    "attendanceClosureDate" DATE,
    "attendancePrescribedHours" INTEGER,
    "generalCode" TEXT NOT NULL DEFAULT '',
    "generalName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "internal_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_movements" (
    "id" SERIAL NOT NULL,
    "studentId" INTEGER NOT NULL,
    "type" "MovementType" NOT NULL,
    "movedOn" DATE NOT NULL,
    "fromAcademicYear" INTEGER NOT NULL,
    "fromBranchId" INTEGER NOT NULL,
    "toAcademicYear" INTEGER NOT NULL,
    "toBranchId" INTEGER NOT NULL,
    "semesterNo" INTEGER,
    "regulation" TEXT NOT NULL DEFAULT '',
    "reference" TEXT NOT NULL DEFAULT '',
    "remarks" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_halls_name_key" ON "exam_halls"("name");

-- CreateIndex
CREATE UNIQUE INDEX "holidays_date_key" ON "holidays"("date");

-- CreateIndex
CREATE UNIQUE INDEX "internal_tests_levelId_code_key" ON "internal_tests"("levelId", "code");

-- CreateIndex
CREATE INDEX "student_movements_studentId_idx" ON "student_movements"("studentId");

-- AddForeignKey
ALTER TABLE "internal_tests" ADD CONSTRAINT "internal_tests_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_movements" ADD CONSTRAINT "student_movements_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_movements" ADD CONSTRAINT "student_movements_fromBranchId_fkey" FOREIGN KEY ("fromBranchId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_movements" ADD CONSTRAINT "student_movements_toBranchId_fkey" FOREIGN KEY ("toBranchId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
