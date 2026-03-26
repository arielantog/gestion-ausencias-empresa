import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pool } from "../config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function initDb() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = await fs.readFile(schemaPath, "utf8");
  await pool.query(sql);

  await pool.query(`
    ALTER TABLE leave_requests
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  `);

  await pool.query(`
    ALTER TABLE people
    ADD COLUMN IF NOT EXISTS hire_date DATE
  `);

  await pool.query(`
    ALTER TABLE people
    DROP COLUMN IF EXISTS team
  `);

  await pool.query(`
    ALTER TABLE people
    DROP COLUMN IF EXISTS role
  `);

  await pool.query(`
    ALTER TABLE coordinators
    DROP COLUMN IF EXISTS area
  `);

  await pool.query(`
    ALTER TABLE coordinators
    ADD COLUMN IF NOT EXISTS email TEXT
  `);

  await pool.query(`
    ALTER TABLE app_users
    DROP CONSTRAINT IF EXISTS app_users_check
  `);

  await pool.query(`
    UPDATE app_users u
    SET person_id = p.id
    FROM coordinators c
    JOIN people p ON p.full_name = c.full_name
    WHERE u.coordinator_id = c.id
      AND u.role = 'coordinator'
      AND u.person_id IS NULL
  `);

  await pool.query(`
    ALTER TABLE app_users
    ADD CONSTRAINT app_users_check
    CHECK (
      (role = 'employee' AND person_id IS NOT NULL AND coordinator_id IS NULL) OR
      (role = 'coordinator' AND coordinator_id IS NOT NULL AND person_id IS NOT NULL)
    )
  `);

  await pool.query(`
    UPDATE leave_requests
    SET
      unit = 'hours',
      quantity = quantity * 8,
      updated_at = NOW()
    WHERE start_date = end_date
      AND unit = 'days'
  `);

  await pool.query(`
    ALTER TABLE leave_requests
    DROP COLUMN IF EXISTS coordinator_id
  `);

  await pool.query(`
    DELETE FROM auth_sessions
    WHERE expires_at < NOW()
  `);

  console.log("Base de datos inicializada correctamente.");
}

initDb()
  .catch((error) => {
    console.error("Error inicializando la base:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
