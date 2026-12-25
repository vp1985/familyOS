import { db } from "../lib/db";
import { sendDueEventReminders } from "../lib/event-reminders";

sendDueEventReminders()
  .then((sent) => { if (sent > 0) console.log(`${sent} Terminerinnerung(en) verschickt.`); })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
