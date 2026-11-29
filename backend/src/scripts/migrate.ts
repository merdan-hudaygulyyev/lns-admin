import fs from "fs/promises";
import path from "path";
import { pool } from "../config/database";
import { logger } from "../config/logger";
import { decryptPassport, passportPrefixHashes } from "../utils/crypto";

/** Runs every numbered schema file in order. `00_create_database.sql` is setup only. */
async function main(): Promise<void> {
  const sqlDir = path.resolve(process.cwd(), "sql");
  const files = (await fs.readdir(sqlDir))
    .filter((file) => /^\d{2}_.*\.sql$/.test(file) && !file.startsWith("00_"))
    .sort();

  for (const file of files) {
    const sql = await fs.readFile(path.join(sqlDir, file), "utf8");
    await pool.query(sql);
    logger.info("Applied schema file", { file });
  }

  // Backfill passport prefix indexes for rows created before this column existed.
  const pending = await pool.query<{ id: string; passport_number: string }>(
    `SELECT id, passport_number FROM members
     WHERE cardinality(passport_prefix_hashes) = 0`,
  );
  for (const row of pending.rows) {
    const prefixes = passportPrefixHashes(decryptPassport(row.passport_number));
    await pool.query(
      "UPDATE members SET passport_prefix_hashes = $2 WHERE id = $1",
      [row.id, prefixes],
    );
  }
  if (pending.rows.length) {
    logger.info("Backfilled passport prefix indexes", { members: pending.rows.length });
  }

  logger.info("Database schema is up to date");
}

main()
  .catch((error: unknown) => {
    logger.error("Migration failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  })
  .finally(() => {
    void pool.end();
  });
