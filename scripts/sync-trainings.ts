import { db } from "../lib/db";
import { syncAllTrainings } from "../lib/trainings";

syncAllTrainings()
  .then((failed) => { if (failed > 0) process.exitCode = 1; })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
