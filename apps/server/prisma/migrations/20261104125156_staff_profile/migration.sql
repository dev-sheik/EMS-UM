/*
  Warnings:

  - You are about to drop the column `isActive` on the `staff` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "StaffCategory" AS ENUM ('INTERNAL', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'RELIEVED', 'RETIRED');

-- CreateEnum
CREATE TYPE "EntryMode" AS ENUM ('STRICT', 'LEGACY');

-- CreateEnum
CREATE TYPE "PreferredContact" AS ENUM ('COLLEGE', 'RESIDENTIAL');

-- AlterTable
ALTER TABLE "staff" DROP COLUMN "isActive",
ADD COLUMN     "attendanceEntryMode" "EntryMode" NOT NULL DEFAULT 'STRICT',
ADD COLUMN     "bankAccountName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankAccountNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankBranch" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "boardId" INTEGER,
ADD COLUMN     "category" "StaffCategory" NOT NULL DEFAULT 'INTERNAL',
ADD COLUMN     "code" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "collegeAddress" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "collegeEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "collegePhone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "collegePin" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "dateOfBirth" DATE,
ADD COLUMN     "dateOfRetirement" DATE,
ADD COLUMN     "designation" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "distanceKm" INTEGER,
ADD COLUMN     "fare" DECIMAL(12,2),
ADD COLUMN     "gender" "Gender",
ADD COLUMN     "ifscCode" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "institution" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "internalMarkEntryMode" "EntryMode" NOT NULL DEFAULT 'STRICT',
ADD COLUMN     "location" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "practicalPg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "practicalUg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "preferredContact" "PreferredContact" NOT NULL DEFAULT 'COLLEGE',
ADD COLUMN     "qpSettingPg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "qpSettingUg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "qualification" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "residentialAddress" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "residentialEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "residentialPhone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "residentialPin" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "valuationPg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "valuationUg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "vivaPg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "vivaUg" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "yearsOfExperience" DOUBLE PRECISION,
ALTER COLUMN "loginId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "staff_category_idx" ON "staff"("category");

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "boards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
