import { db } from "../lib/db";
import { listAdultAccounts, resetAdultPassword } from "../lib/password-reset";

async function main() {
  const email = process.argv[2];
  const result = email ? await resetAdultPassword(email) : null;
  if (!result) {
    console.log(email ? "Zu dieser E-Mail gibt es keinen Zugang für Erwachsene." : "Bitte die E-Mail des Zugangs angeben.");
    console.log("Vorhandene Zugänge:");
    for (const account of await listAdultAccounts()) console.log(`  ${account.email} (${account.name})`);
    process.exitCode = 1;
    return;
  }
  console.log(`Neues Passwort für ${result.name} (${result.email}): ${result.password}`);
  console.log("Alle Geräte sind abgemeldet. Nach dem Einloggen unter „Mein Konto“ ein eigenes Passwort setzen.");
  if (result.locked) console.log("Achtung: Dieser Zugang ist gesperrt. Entsperren geht unter „Familie“.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
