-- Damaged seats move from seat numbers to permanent grid positions ({row, column}, 1-based).
ALTER TABLE "exam_halls" ADD COLUMN "damagedPositions" JSONB NOT NULL DEFAULT '[]';

-- Convert the seat numbers stored so far, using each hall's own layout.
UPDATE "exam_halls" h
SET "damagedPositions" = COALESCE((
  SELECT jsonb_agg(jsonb_build_object('row', p.row_no, 'column', p.col_no) ORDER BY p.row_no, p.col_no)
  FROM (
    SELECT
      CASE WHEN h."numberingOrder"::text = 'VERTICAL' THEN pos ELSE line END + 1 AS row_no,
      CASE WHEN h."numberingOrder"::text = 'VERTICAL' THEN line ELSE pos END + 1 AS col_no
    FROM (
      SELECT
        line,
        CASE WHEN h.direction::text = 'CURVED' AND line % 2 = 1 THEN len - 1 - step ELSE step END AS pos
      FROM (
        SELECT
          (n - 1) / len AS line,
          (n - 1) % len AS step,
          len
        FROM unnest(h."damagedSeats") AS n,
             LATERAL (SELECT CASE WHEN h."numberingOrder"::text = 'VERTICAL' THEN h."rowCount" ELSE h."columnCount" END AS len) l
        WHERE n >= 1 AND n <= h.occupants
      ) a
    ) b
  ) p
), '[]'::jsonb);

ALTER TABLE "exam_halls" DROP COLUMN "damagedSeats";
ALTER TABLE "exam_halls" RENAME COLUMN "damagedPositions" TO "damagedSeats";
