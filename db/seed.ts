/**
 * Starter database seed script (run with: pnpm db:seed).
 *
 * TODO (DB dev): Seed 1 demo workspace ("acme"), 3 users (admin, manager, member),
 * 2-3 sample projects & tasks, and a few sample time entries / timesheets.
 * Never run seed data in production.
 */
import "dotenv/config";

async function main() {
  console.log("Seed placeholder: PostgreSQL schema has not been added yet.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
