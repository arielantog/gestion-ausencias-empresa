import crypto from "node:crypto";

import { pool } from "../config/db.js";

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");
}

function buildHireDate(index) {
  const baseDate = new Date("2018-01-15T00:00:00");
  baseDate.setDate(baseDate.getDate() + index * 83);
  return baseDate.toISOString().slice(0, 10);
}

const coordinatorSpecs = [
  { fullName: "Nicolas Sueldo", email: "" },
  { fullName: "Ariel Antognini", email: "ariel.antognini@psolutions.tech" },
  { fullName: "Juan Manuel Fernandez", email: "" },
  { fullName: "Nicolas Farro", email: "" },
  { fullName: "Gastón Marino", email: "" }
];

const collaboratorNames = [
  "Eliana Vera",
  "Pablo Cabrera",
  "Uriel Sueldo",
  "Alejo Flores",
  "Ariel Lopez",
  "Camila Rodriguez",
  "Exequiel Vazquez",
  "Facundo Sanchez",
  "Martin Boglione",
  "Nicolas Fernandez",
  "Agustín Gonzales",
  "Agustín Leli",
  "Alberto",
  "Alexis",
  "Gonzalo Ianotti",
  "Julissa",
  "Martina Brañas",
  "Natalia",
  "Sol Viscardi",
  "Virginia"
];

async function seedDb() {
  await pool.query("BEGIN");

  try {
    await pool.query(`
      TRUNCATE TABLE
        auth_sessions,
        leave_requests,
        special_days,
        app_users,
        people,
        coordinators,
        leave_types
      RESTART IDENTITY CASCADE
    `);

    await pool.query(`
      INSERT INTO leave_types (id, label, unit)
      VALUES
        ('vacaciones', 'Vacaciones', 'days'),
        ('estudio', 'Dia de estudio', 'days'),
        ('medico', 'Medico programado', 'hours'),
        ('tramites', 'Tramites personales', 'hours')
    `);

    const coordinatorIdsByName = new Map();
    for (const coordinator of coordinatorSpecs) {
      const result = await pool.query(
        `INSERT INTO coordinators (full_name, email, active)
         VALUES ($1, $2, TRUE)
         RETURNING id`,
        [coordinator.fullName, coordinator.email || null]
      );
      coordinatorIdsByName.set(coordinator.fullName, result.rows[0].id);
    }

    const allPeople = [
      ...coordinatorSpecs.map(({ fullName }, index) => ({
        fullName,
        coordinatorName: fullName,
        role: "coordinator",
        hireDate: buildHireDate(index)
      })),
      ...collaboratorNames.map((fullName, index) => ({
        fullName,
        coordinatorName: coordinatorSpecs[index % coordinatorSpecs.length].fullName,
        role: "employee",
        hireDate: buildHireDate(index + coordinatorSpecs.length)
      }))
    ];

    const peopleIdsByName = new Map();
    for (const person of allPeople) {
      const result = await pool.query(
        `INSERT INTO people (full_name, coordinator_id, hire_date, active)
         VALUES ($1, $2, $3, TRUE)
         RETURNING id`,
        [
          person.fullName,
          coordinatorIdsByName.get(person.coordinatorName) ?? null,
          person.hireDate
        ]
      );
      peopleIdsByName.set(person.fullName, result.rows[0].id);
    }

    const passwordHash = hashPassword("demo123");
    for (const person of allPeople) {
      const username = slugify(person.fullName);
      const personId = peopleIdsByName.get(person.fullName);
      const coordinatorId = person.role === "coordinator"
        ? coordinatorIdsByName.get(person.fullName)
        : null;

      await pool.query(
        `INSERT INTO app_users (username, password_hash, role, person_id, coordinator_id, active)
         VALUES ($1, $2, $3, $4, $5, TRUE)`,
        [username, passwordHash, person.role, personId, coordinatorId]
      );
    }

    await pool.query("COMMIT");
    console.log("Base reiniciada con el nuevo padron. Todas las claves demo usan demo123.");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

seedDb()
  .catch((error) => {
    console.error("Error sincronizando padron base:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
