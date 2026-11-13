-- D.A. is paid per half day and per full day for each duty (local and out-of-station
-- are separate fixed-rate rows), so the two columns are renamed in place and keep their data.
ALTER TABLE "remuneration_rates" RENAME COLUMN "daLocal" TO "daHalfDay";
ALTER TABLE "remuneration_rates" RENAME COLUMN "daOutstation" TO "daFullDay";
