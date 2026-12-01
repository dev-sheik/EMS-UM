-- The valuation (VAL) and online exam (OEX) marks behind an end semester mark, kept when marks come from the mark sheet upload.
ALTER TABLE "external_marks" ADD COLUMN "valuationMark" DECIMAL(6,2);
ALTER TABLE "external_marks" ADD COLUMN "onlineExamMark" DECIMAL(6,2);
