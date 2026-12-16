-- needPartNumber is no longer asked for in the form: keep the column, store null unless a value is supplied.
ALTER TABLE "programme_versions" ALTER COLUMN "needPartNumber" DROP NOT NULL,
ALTER COLUMN "needPartNumber" DROP DEFAULT;
