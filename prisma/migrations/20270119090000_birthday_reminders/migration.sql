-- Merkt sich verschickte Geburtstagserinnerungen. birthdayId ist ein Profil oder ein Eintrag aus "Birthday".
CREATE TABLE "BirthdayReminder" (
    "birthdayId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "daysBefore" INTEGER NOT NULL,

    CONSTRAINT "BirthdayReminder_pkey" PRIMARY KEY ("birthdayId","userId","date","daysBefore")
);

CREATE INDEX "BirthdayReminder_userId_idx" ON "BirthdayReminder"("userId");

CREATE INDEX "BirthdayReminder_date_idx" ON "BirthdayReminder"("date");

ALTER TABLE "BirthdayReminder" ADD CONSTRAINT "BirthdayReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
