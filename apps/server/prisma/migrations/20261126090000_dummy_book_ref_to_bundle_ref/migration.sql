-- The B.R.No. of a dummy numbered paper is the bundle reference number. The column is renamed in place, so no data changes.
ALTER TABLE "dummy_numbers" RENAME COLUMN "bookRefNo" TO "bundleRefNo";
