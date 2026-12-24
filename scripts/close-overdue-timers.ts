import { db } from "../lib/db";
import { closeOverdueTimers } from "../lib/task-time-store";

closeOverdueTimers()
  .then((closed) => console.log(`${closed} Zeitmessung(en) um Mitternacht gestoppt.`))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
