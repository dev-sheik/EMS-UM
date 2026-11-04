-- CreateEnum
CREATE TYPE "HscMedium" AS ENUM ('TAMIL', 'OTHER');

-- CreateEnum
CREATE TYPE "BoardingStatus" AS ENUM ('DAY_SCHOLAR', 'HOSTELLER');

-- CreateEnum
CREATE TYPE "AdmissionQuota" AS ENUM ('MANAGEMENT', 'GOVERNMENT_MERIT', 'SPORTS', 'SEVEN_POINT_FIVE', 'OTHERS');

-- CreateEnum
CREATE TYPE "AdmissionMode" AS ENUM ('REGULAR', 'REJOIN', 'TRANSFER', 'LATERAL');

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ALIVE', 'BREAK', 'DISCONTINUED');

-- CreateEnum
CREATE TYPE "NcrfEligibility" AS ENUM ('HSC', 'DIPLOMA', 'UG_3', 'UG_4');

-- CreateTable
CREATE TABLE "students" (
    "id" SERIAL NOT NULL,
    "academicYear" INTEGER NOT NULL,
    "branchId" INTEGER NOT NULL,
    "admissionNo" TEXT NOT NULL,
    "admissionDate" DATE,
    "rollNo" TEXT NOT NULL DEFAULT '',
    "section" TEXT NOT NULL DEFAULT '',
    "registerNo" TEXT,
    "name" TEXT NOT NULL,
    "nameInTamil" TEXT NOT NULL DEFAULT '',
    "nameInUnicode" TEXT NOT NULL DEFAULT '',
    "gender" "Gender",
    "bloodGroup" TEXT NOT NULL DEFAULT '',
    "dateOfBirth" DATE,
    "hscMedium" "HscMedium",
    "partISelected" TEXT NOT NULL DEFAULT '',
    "nationality" TEXT NOT NULL DEFAULT '',
    "religion" TEXT NOT NULL DEFAULT '',
    "community" TEXT NOT NULL DEFAULT '',
    "caste" TEXT NOT NULL DEFAULT '',
    "guardianName" TEXT NOT NULL DEFAULT '',
    "doorNoStreet" TEXT NOT NULL DEFAULT '',
    "townTaluk" TEXT NOT NULL DEFAULT '',
    "cityDistrict" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "country" TEXT NOT NULL DEFAULT '',
    "pinCode" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "aadhaarNo" TEXT NOT NULL DEFAULT '',
    "nameInAadhaar" TEXT NOT NULL DEFAULT '',
    "emisNo" TEXT NOT NULL DEFAULT '',
    "umisNo" TEXT NOT NULL DEFAULT '',
    "nadAbcId" TEXT NOT NULL DEFAULT '',
    "boardingStatus" "BoardingStatus",
    "admissionQuota" "AdmissionQuota",
    "admissionMode" "AdmissionMode" NOT NULL DEFAULT 'REGULAR',
    "semesterAdmitted" INTEGER,
    "regulation" TEXT NOT NULL DEFAULT '',
    "status" "StudentStatus" NOT NULL DEFAULT 'ALIVE',
    "statusSemester" INTEGER,
    "ncrfEligibility" "NcrfEligibility",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_admissionNo_key" ON "students"("admissionNo");

-- CreateIndex
CREATE UNIQUE INDEX "students_registerNo_key" ON "students"("registerNo");

-- CreateIndex
CREATE INDEX "students_branchId_academicYear_idx" ON "students"("branchId", "academicYear");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "programmes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
