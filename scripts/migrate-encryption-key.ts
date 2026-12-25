// Re-encrypts saved credentials with APP_KEY. Steps: docs/encryption-key.md.
import "dotenv/config";
import { migrateStoredSecrets } from "../app/Services/secretMigrationService";
import { closeDatabase, database } from "../database/drizzle";

const dryRun = process.argv.includes("--check");
let failed = true;

try {
    const report = await migrateStoredSecrets({
        appKey: process.env.APP_KEY || "",
        legacyKey: process.env.APP_ENCRYPTION_KEY,
        dryRun,
    });
    console.log(`Saved credentials found (${database.dialect}): ${report.total}`);
    console.log(`Already encrypted with APP_KEY: ${report.current}`);
    console.log(`${dryRun ? "To migrate" : "Migrated and verified"}: ${report.migrated}`);
    console.log(`Failed: ${report.failures.length}`);
    for (const { where, reason } of report.failures) console.error(`- ${where} ${reason}.`);
    if (report.failures.length > 0) console.error("Nothing was changed.");
    failed = report.failures.length > 0 || (dryRun && report.migrated > 0);
} catch (error) {
    console.error(error instanceof Error ? error.message : "The migration failed.");
}

await closeDatabase();
process.exitCode = failed ? 1 : 0;
