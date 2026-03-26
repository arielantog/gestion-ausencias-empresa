import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import nodemailer from "nodemailer";

import { pool } from "./config/db.js";

dotenv.config();

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, "../frontend");
const port = Number(process.env.PORT) || 3000;
const sessionCookieName = "ga_session";
const sessionDurationMs = 1000 * 60 * 60 * 12;
const mailConfig = {
  host: process.env.MAIL_HOST?.trim(),
  port: Number(process.env.MAIL_PORT) || 587,
  secure: String(process.env.MAIL_SECURE).toLowerCase() === "true",
  user: process.env.MAIL_USER?.trim(),
  pass: process.env.MAIL_PASS?.trim(),
  from: process.env.MAIL_FROM?.trim() || "Gestion de Ausencias <no-reply@psolutions.tech>"
};
let mailTransporter = null;

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  if (req.path === "/" || req.path.endsWith(".js") || req.path.endsWith(".css")) {
    res.setHeader("Cache-Control", "no-store");
  }
  next();
});
app.use(express.static(frontendDir));

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function isMailConfigured() {
  return Boolean(mailConfig.host && mailConfig.user && mailConfig.pass);
}

function getMailTransporter() {
  if (!isMailConfigured()) {
    return null;
  }

  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: mailConfig.host,
      port: mailConfig.port,
      secure: mailConfig.secure,
      auth: {
        user: mailConfig.user,
        pass: mailConfig.pass
      }
    });
  }

  return mailTransporter;
}

function formatMailDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

async function getPendingApprovalEmailPayload(requestId) {
  const result = await pool.query(
    `SELECT
       lr.id,
       lr.start_date::text AS "startDate",
       lr.end_date::text AS "endDate",
       lr.quantity::float8 AS quantity,
       lr.unit,
       lr.reason,
       p.full_name AS "personName",
       c.full_name AS "coordinatorName",
       c.email AS "coordinatorEmail",
       lt.label AS "typeLabel"
     FROM leave_requests lr
     JOIN people p ON p.id = lr.person_id
     LEFT JOIN coordinators c ON c.id = p.coordinator_id
     JOIN leave_types lt ON lt.id = lr.leave_type_id
     WHERE lr.id = $1`,
    [requestId]
  );

  return result.rows[0] ?? null;
}

async function sendPendingApprovalEmail(requestId) {
  const transporter = getMailTransporter();
  if (!transporter) {
    console.log("SMTP no configurado. Se omite el envio de mails de aprobacion pendiente.");
    return;
  }

  const payload = await getPendingApprovalEmailPayload(requestId);
  if (!payload?.coordinatorEmail) {
    return;
  }

  const requestedRange = payload.startDate === payload.endDate
    ? formatMailDate(payload.startDate)
    : `${formatMailDate(payload.startDate)} al ${formatMailDate(payload.endDate)}`;
  const requestedQuantity = `${payload.quantity} ${payload.unit === "days" ? "dia/s" : "hora/s"}`;
  const reasonLine = payload.reason?.trim() ? payload.reason.trim() : "Sin detalle";

  await transporter.sendMail({
    from: mailConfig.from,
    to: payload.coordinatorEmail,
    subject: `Nueva aprobacion pendiente: ${payload.personName}`,
    text: [
      `Hola ${payload.coordinatorName || "coordinacion"},`,
      "",
      `Tenes una nueva solicitud pendiente de aprobacion en Gestion de Ausencias.`,
      "",
      `Colaborador: ${payload.personName}`,
      `Tipo: ${payload.typeLabel}`,
      `Fechas: ${requestedRange}`,
      `Cantidad: ${requestedQuantity}`,
      `Detalle: ${reasonLine}`,
      "",
      `Ingresa al portal para revisarla.`
    ].join("\n"),
    html: `
      <p>Hola ${payload.coordinatorName || "coordinacion"},</p>
      <p>Tenes una nueva solicitud pendiente de aprobacion en <strong>Gestion de Ausencias</strong>.</p>
      <ul>
        <li><strong>Colaborador:</strong> ${payload.personName}</li>
        <li><strong>Tipo:</strong> ${payload.typeLabel}</li>
        <li><strong>Fechas:</strong> ${requestedRange}</li>
        <li><strong>Cantidad:</strong> ${requestedQuantity}</li>
        <li><strong>Detalle:</strong> ${reasonLine}</li>
      </ul>
      <p>Ingresa al portal para revisarla.</p>
    `
  });
}

function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .reduce((acc, item) => {
      const separatorIndex = item.indexOf("=");
      if (separatorIndex === -1) return acc;
      const key = item.slice(0, separatorIndex);
      const value = item.slice(separatorIndex + 1);
      acc[key] = decodeURIComponent(value);
      return acc;
    }, {});
}

function setSessionCookie(res, token, expiresAt) {
  const expires = new Date(expiresAt).toUTCString();
  res.setHeader(
    "Set-Cookie",
    `${sessionCookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${sessionCookieName}=; Path=/; HttpOnly; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
}

function mapUserRow(row) {
  return {
    id: row.user_id,
    username: row.username,
    role: row.role,
    personId: row.person_id,
    coordinatorId: row.coordinator_id ?? row.person_coordinator_id,
    displayName: row.display_name,
    hireDate: row.hire_date
  };
}

async function getUserByToken(token) {
  const result = await pool.query(
    `SELECT
       u.id AS user_id,
       u.username,
       u.role,
       u.person_id,
       u.coordinator_id,
       p.full_name AS display_name,
       p.coordinator_id AS person_coordinator_id,
       p.hire_date::text AS hire_date,
       c.full_name AS coordinator_display_name
     FROM auth_sessions s
     JOIN app_users u ON u.id = s.user_id
     LEFT JOIN people p ON p.id = u.person_id
     LEFT JOIN coordinators c ON c.id = u.coordinator_id
     WHERE s.token = $1
       AND s.expires_at > NOW()
       AND u.active = TRUE`,
    [token]
  );

  if (!result.rowCount) {
    return null;
  }

  const row = result.rows[0];
  return {
    id: row.user_id,
    username: row.username,
    role: row.role,
    personId: row.person_id,
    coordinatorId: row.coordinator_id ?? row.person_coordinator_id,
    displayName: row.display_name ?? row.coordinator_display_name,
    hireDate: row.hire_date
  };
}

async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[sessionCookieName];

    if (!token) {
      return res.status(401).json({ message: "Sesion no iniciada." });
    }

    const user = await getUserByToken(token);

    if (!user) {
      clearSessionCookie(res);
      return res.status(401).json({ message: "Sesion invalida o vencida." });
    }

    req.auth = { token, user };
    return next();
  } catch (error) {
    return next(error);
  }
}

async function getPeople(authUser) {
  if (authUser.role === "employee") {
    const result = await pool.query(
      `SELECT
         p.id,
         p.full_name AS name,
         p.coordinator_id AS "coordinatorId",
         p.hire_date::text AS "hireDate",
         EXISTS(
           SELECT 1
           FROM app_users u
           WHERE u.person_id = p.id
             AND u.role = 'coordinator'
             AND u.active = TRUE
         ) AS "isCoordinator"
       FROM people
       p
       WHERE p.id = $1 AND p.active = TRUE`,
      [authUser.personId]
    );

    return result.rows;
  }

  const result = await pool.query(
    `SELECT
       p.id,
       p.full_name AS name,
       p.coordinator_id AS "coordinatorId",
       p.hire_date::text AS "hireDate",
       EXISTS(
         SELECT 1
         FROM app_users u
         WHERE u.person_id = p.id
           AND u.role = 'coordinator'
           AND u.active = TRUE
       ) AS "isCoordinator"
     FROM people p
     WHERE p.active = TRUE
     ORDER BY p.full_name`
  );

  return result.rows;
}

async function getCoordinators(authUser) {
  if (authUser.role === "employee") {
    const result = await pool.query(
      `SELECT id, full_name AS name, email
       FROM coordinators
       WHERE id = $1 AND active = TRUE`,
      [authUser.coordinatorId]
    );

    return result.rows;
  }

  const result = await pool.query(
    `SELECT id, full_name AS name, email
     FROM coordinators
     WHERE active = TRUE
     ORDER BY full_name`
  );

  return result.rows;
}

async function getLeaveTypes() {
  const result = await pool.query(
    `SELECT id, label, unit
     FROM leave_types
     WHERE active = TRUE
     ORDER BY label`
  );

  return result.rows;
}

async function getRequests(authUser) {
  const filters = [];
  const values = [];

  if (authUser.role === "employee") {
    values.push(authUser.personId);
    filters.push(`lr.person_id = $${values.length}`);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const result = await pool.query(
    `SELECT
       lr.id,
       lr.person_id AS "personId",
       p.coordinator_id AS "coordinatorId",
       lr.leave_type_id AS type,
       lr.start_date::text AS "startDate",
       lr.end_date::text AS "endDate",
       lr.quantity::float8 AS quantity,
       lr.unit,
       lr.status,
       lr.submitted_at AS "submittedAt",
       lr.reason,
       lr.approver_comment AS "approverComment",
       p.full_name AS "personName",
       c.full_name AS "coordinatorName",
       lt.label AS "typeLabel"
     FROM leave_requests lr
     JOIN people p ON p.id = lr.person_id
     LEFT JOIN coordinators c ON c.id = p.coordinator_id
     JOIN leave_types lt ON lt.id = lr.leave_type_id
     ${whereClause}
     ORDER BY lr.submitted_at DESC, lr.id DESC`,
    values
  );

  return result.rows;
}

async function getSpecialDays() {
  const result = await pool.query(
    `SELECT
       id,
       work_date::text AS date,
       name,
       type,
       work_hours::float8 AS "workHours",
       notes
     FROM special_days
     ORDER BY work_date ASC`
  );

  return result.rows;
}

function getUpcomingHolidayMonths() {
  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  const nextMonthDate = new Date(currentYear, currentMonth + 1, 1);

  return [
    { year: currentYear, month: currentMonth },
    { year: nextMonthDate.getFullYear(), month: nextMonthDate.getMonth() }
  ];
}

async function getArgentinaHolidaySuggestions() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const targetMonths = getUpcomingHolidayMonths();
  const years = [...new Set(targetMonths.map((item) => item.year))];

  const responses = await Promise.all(
    years.map(async (year) => {
      const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/AR`);
      if (!response.ok) {
        throw new Error(`No se pudieron obtener feriados sugeridos para ${year}.`);
      }
      return response.json();
    })
  );

  const configuredDates = await pool.query(
    `SELECT work_date::text AS date
     FROM special_days`
  );
  const configuredDateSet = new Set(configuredDates.rows.map((item) => item.date));

  return responses
    .flat()
    .filter((item) => item.date >= todayIso)
    .filter((item) =>
      targetMonths.some((target) => {
        const date = new Date(`${item.date}T00:00:00`);
        return date.getFullYear() === target.year && date.getMonth() === target.month;
      })
    )
    .map((item) => ({
      date: item.date,
      name: item.localName || item.name,
      englishName: item.name,
      configured: configuredDateSet.has(item.date),
      source: "Nager.Date"
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};

    if (!username || !password) {
      return res.status(400).json({ message: "Usuario y password son obligatorios." });
    }

    const result = await pool.query(
      `SELECT
         u.id AS user_id,
         u.username,
         u.password_hash,
         u.role,
         u.person_id,
         u.coordinator_id,
         p.full_name AS display_name,
         p.coordinator_id AS person_coordinator_id,
         p.hire_date::text AS hire_date,
         c.full_name AS coordinator_display_name
       FROM app_users u
       LEFT JOIN people p ON p.id = u.person_id
       LEFT JOIN coordinators c ON c.id = u.coordinator_id
       WHERE LOWER(u.username) = LOWER($1)
         AND u.active = TRUE`,
      [String(username).trim()]
    );

    if (!result.rowCount || result.rows[0].password_hash !== hashPassword(password)) {
      return res.status(401).json({ message: "Credenciales invalidas." });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + sessionDurationMs);
    await pool.query(
      `INSERT INTO auth_sessions (user_id, token, expires_at)
       VALUES ($1, $2, $3)`,
      [result.rows[0].user_id, token, expiresAt.toISOString()]
    );

    setSessionCookie(res, token, expiresAt);
    const user = mapUserRow(result.rows[0]);
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/auth/logout", requireAuth, async (req, res, next) => {
  try {
    await pool.query("DELETE FROM auth_sessions WHERE token = $1", [req.auth.token]);
    clearSessionCookie(res);
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  res.json({ user: req.auth.user });
});

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      service: "gestion-ausencias-empresa",
      database: "connected",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/bootstrap", requireAuth, async (req, res, next) => {
  try {
    const authUser = req.auth.user;
    const [people, coordinators, leaveTypes, requests, specialDays] = await Promise.all([
      getPeople(authUser),
      getCoordinators(authUser),
      getLeaveTypes(),
      getRequests(authUser),
      getSpecialDays()
    ]);

    res.json({
      currentUser: authUser,
      people,
      coordinators,
      leaveTypes,
      requests,
      specialDays
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/requests", requireAuth, async (req, res, next) => {
  try {
    const authUser = req.auth.user;
    let personId = authUser.personId;
    const { type, startDate, endDate, quantity, reason } = req.body ?? {};

    if (!personId || !type || !startDate || !endDate || !quantity) {
      return res.status(400).json({ message: "Faltan datos obligatorios para crear la solicitud." });
    }

    if (endDate < startDate) {
      return res.status(400).json({ message: "La fecha hasta debe ser igual o mayor a la fecha desde." });
    }

    const isSingleDay = startDate === endDate;
    const normalizedUnit = isSingleDay ? "hours" : "days";
    const normalizedQuantity = isSingleDay
      ? Number(quantity)
      : Math.floor((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1;

    if (!Number.isFinite(normalizedQuantity) || normalizedQuantity <= 0) {
      return res.status(400).json({ message: "La cantidad calculada para la solicitud no es valida." });
    }

    const result = await pool.query(
      `INSERT INTO leave_requests (
         person_id,
         leave_type_id,
         start_date,
         end_date,
         quantity,
         unit,
         status,
         reason
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', COALESCE($7, ''))
       RETURNING id`,
      [personId, type, startDate, endDate, normalizedQuantity, normalizedUnit, reason]
    );

    const request = await getRequests({
      ...authUser,
      role: "coordinator"
    });
    const created = request.find((item) => item.id === result.rows[0].id);
    void sendPendingApprovalEmail(result.rows[0].id).catch((mailError) => {
      console.error("No se pudo enviar el mail de aprobacion pendiente:", mailError.message);
    });
    return res.status(201).json(created);
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/requests/:id/status", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.user.role !== "coordinator") {
      return res.status(403).json({ message: "Solo coordinacion puede aprobar solicitudes." });
    }

    const id = Number(req.params.id);
    const { status, approverComment = "" } = req.body ?? {};

    if (!["approved", "rejected", "pending"].includes(status)) {
      return res.status(400).json({ message: "Estado invalido." });
    }

    const update = await pool.query(
      `UPDATE leave_requests
       SET status = $2,
           approver_comment = $3,
           updated_at = NOW()
       WHERE id = $1
         AND EXISTS (
           SELECT 1
           FROM people p
           WHERE p.id = leave_requests.person_id
             AND p.coordinator_id = $4
         )
       RETURNING id`,
      [id, status, String(approverComment).trim(), req.auth.user.coordinatorId]
    );

    if (!update.rowCount) {
      return res.status(404).json({ message: "Solicitud no encontrada o fuera de tu coordinacion." });
    }

    const requests = await getRequests(req.auth.user);
    return res.json(requests.find((item) => item.id === id));
  } catch (error) {
    return next(error);
  }
});

app.post("/api/special-days", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.user.role !== "coordinator") {
      return res.status(403).json({ message: "Solo coordinacion puede crear dias especiales." });
    }

    const { date, name, type, workHours, notes = "" } = req.body ?? {};

    if (!date || !name || !type || workHours === undefined) {
      return res.status(400).json({ message: "Faltan datos para registrar el dia especial." });
    }

    const result = await pool.query(
      `INSERT INTO special_days (work_date, name, type, work_hours, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
         id,
         work_date::text AS date,
         name,
         type,
         work_hours::float8 AS "workHours",
         notes`,
      [date, name, type, Number(workHours), String(notes).trim()]
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/special-days/:id", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.user.role !== "coordinator") {
      return res.status(403).json({ message: "Solo coordinacion puede eliminar dias especiales." });
    }

    const result = await pool.query("DELETE FROM special_days WHERE id = $1", [Number(req.params.id)]);

    if (!result.rowCount) {
      return res.status(404).json({ message: "Dia especial no encontrado." });
    }

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

app.get("/api/holiday-suggestions", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.user.role !== "coordinator") {
      return res.status(403).json({ message: "Solo coordinacion puede consultar sugerencias de feriados." });
    }

    const suggestions = await getArgentinaHolidaySuggestions();
    return res.json({ suggestions });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/people/:id/coordinator", requireAuth, async (req, res, next) => {
  try {
    if (req.auth.user.role !== "coordinator") {
      return res.status(403).json({ message: "Solo coordinacion puede reasignar colaboradores." });
    }

    const personId = Number(req.params.id);
    const coordinatorId = Number(req.body?.coordinatorId);

    if (!personId || !coordinatorId) {
      return res.status(400).json({ message: "Persona y coordinador son obligatorios." });
    }

    await pool.query("BEGIN");

    const result = await pool.query(
      `UPDATE people
       SET coordinator_id = $2
       WHERE id = $1
         AND active = TRUE
       RETURNING
         people.id,
         people.full_name AS name,
         people.coordinator_id AS "coordinatorId",
         people.hire_date::text AS "hireDate",
         EXISTS(
           SELECT 1
           FROM app_users u
           WHERE u.person_id = people.id
             AND u.role = 'coordinator'
             AND u.active = TRUE
         ) AS "isCoordinator"`,
      [personId, coordinatorId]
    );

    if (!result.rowCount) {
      await pool.query("ROLLBACK");
      return res.status(404).json({ message: "Colaborador no encontrado." });
    }

    await pool.query("COMMIT");
    return res.json(result.rows[0]);
  } catch (error) {
    await pool.query("ROLLBACK").catch(() => {});
    return next(error);
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(frontendDir, "index.html"));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: "Error interno del servidor." });
});

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
