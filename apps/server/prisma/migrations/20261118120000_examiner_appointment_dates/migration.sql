-- An examiner can be given up to five valuation dates, each in the forenoon or afternoon.
CREATE TABLE "examiner_appointment_dates" (
    "id" SERIAL NOT NULL,
    "appointmentId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "session" "ExamSession" NOT NULL,

    CONSTRAINT "examiner_appointment_dates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "examiner_appointment_dates_appointmentId_date_session_key" ON "examiner_appointment_dates"("appointmentId", "date", "session");

ALTER TABLE "examiner_appointment_dates" ADD CONSTRAINT "examiner_appointment_dates_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "examiner_appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Appointments made before keep their one valuation date, as a forenoon date.
INSERT INTO "examiner_appointment_dates" ("appointmentId", "date", "session")
SELECT "id", "valuationDate", 'FORENOON' FROM "examiner_appointments" WHERE "valuationDate" IS NOT NULL;
