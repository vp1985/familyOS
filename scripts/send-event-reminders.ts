import { sendDueBirthdayReminders } from "../lib/birthday-reminders";
import { db } from "../lib/db";
import { sendDueEventReminders } from "../lib/event-reminders";

async function main() {
  // Eine Störung bei den Terminen hält die Geburtstage nicht auf und umgekehrt.
  for (const [name, run] of [["Terminerinnerung", sendDueEventReminders], ["Geburtstagserinnerung", sendDueBirthdayReminders]] as const) {
    try {
      const sent = await run();
      if (sent > 0) console.log(`${sent} ${name}(en) verschickt.`);
    } catch (error) {
      console.error(`${name}:`, error);
      process.exitCode = 1;
    }
  }
}

main().finally(() => db.$disconnect());
