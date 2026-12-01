const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

let poolConfig = {};

if (process.env.DATABASE_URL) {
  poolConfig.connectionString = process.env.DATABASE_URL;
  if (process.env.DATABASE_URL.includes("sslmode=require") || process.env.NODE_ENV === "production") {
    poolConfig.ssl = { rejectUnauthorized: false };
  }
} else {
  poolConfig = {
    host: process.env.PGHOST || "127.0.0.1",
    port: parseInt(process.env.PGPORT, 10) || 5432,
    database: process.env.PGDATABASE || "caremn",
    user: process.env.PGUSER || "postgres",
    password: process.env.PGPASSWORD !== undefined ? String(process.env.PGPASSWORD) : "postgres",
    connectionTimeoutMillis: 2000,
  };
}

let pool = new Pool(poolConfig);
let activePool = pool;
let isInMemoryFallback = false;

pool.on("error", (err) => {
  if (!isInMemoryFallback) {
    console.error("Unexpected error on idle PostgreSQL client", err);
  }
});

async function query(text, params) {
  return activePool.query(text, params);
}

async function seedFallbackData(p) {
  // Admins
  const admins = [
    ["Pratham", "pratham@gmail.com", "1111"],
    ["Chirag Virdi", "chirag@gmail.com", "2222"],
    ["Vasu Aggarwal", "vasu@gmail.com", "3333"]
  ];
  for (const a of admins) {
    await p.query("INSERT INTO admins (name, email, paswd) VALUES ($1, $2, $3)", a);
  }

  // Students
  const students = [
    ["Rahul Sharma", 101, "SOET", "CSE", "rahul@gmail.com", "1111"],
    ["Priya Verma", 102, "SOET", "IT", "priya@gmail.com", "2222"],
    ["Aman Gupta", 103, "SOET", "AI", "aman@gmail.com", "3333"]
  ];
  for (const s of students) {
    await p.query("INSERT INTO students (sname, sroll, school, dept, email, paswd) VALUES ($1, $2, $3, $4, $5, $6)", s);
  }

  // Sample complaints for Rahul (student_id = 1)
  await p.query(`
    INSERT INTO complaints (
      student_id, complaint, status, category, priority, authority,
      needs_manual_review, category_confidence, priority_confidence,
      overall_confidence, priority_badge, priority_color, ai_classified
    ) VALUES (
      1, 'Water leakage in washroom, room no 204, 2nd Floor, Block A',
      'Pending', 'Infrastructure', 'High', 'Maintenance Department',
      TRUE, 0.72, 0.85, 0.785, 'High Priority', 'red', TRUE
    )
  `);

  await p.query(`
    INSERT INTO complaints (
      student_id, complaint, status, category, priority, authority,
      needs_manual_review, category_confidence, priority_confidence,
      overall_confidence, priority_badge, priority_color, ai_classified
    ) VALUES (
      1, 'Wi-Fi not working properly in computer lab 3, 1st Floor, Block B',
      'Assign', 'Infrastructure', 'Medium', 'Maintenance Department',
      FALSE, 0.91, 0.88, 0.895, 'Medium Priority', 'orange', TRUE
    )
  `);

  // Sample complaint for Priya (student_id = 2)
  await p.query(`
    INSERT INTO complaints (
      student_id, complaint, status, category, priority, authority,
      needs_manual_review, category_confidence, priority_confidence,
      overall_confidence, priority_badge, priority_color, ai_classified
    ) VALUES (
      2, 'Semester examination hall ticket issue, room no 101, Ground Floor, Admin Block',
      'Resolved', 'Examination', 'High', 'Examination Controller',
      FALSE, 0.95, 0.92, 0.935, 'High Priority', 'red', TRUE
    )
  `);
}

// Helper to initialize PostgreSQL schema (creates tables and indexes if not exists)
async function initDb() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf-8");

  try {
    // Try connecting to the configured PostgreSQL instance with a 2-second timeout
    await pool.query("SELECT 1");
    await pool.query(schemaSql);
    activePool = pool;
    console.log("✔ PostgreSQL database schema initialized successfully on live server.");
  } catch (err) {
    console.warn(`\n⚠️  Could not connect to live PostgreSQL server (${err.message}).`);
    console.log("⚡ Activating built-in PostgreSQL in-memory engine (pg-mem) with full relational SQL support...");

    const { newDb } = require("pg-mem");
    const memDb = newDb();
    memDb.public.registerFunction({
      name: "current_timestamp",
      implementation: () => new Date(),
    });

    const adapter = memDb.adapters.createPg();
    activePool = new adapter.Pool();
    isInMemoryFallback = true;

    // Apply schema
    await activePool.query(schemaSql);
    console.log("✔ Relational SQL schema applied to PostgreSQL engine.");

    // Seed default data
    await seedFallbackData(activePool);
    console.log("✔ Pre-seeded initial Admins & Students with sample complaints.");
    console.log("👉 App is 100% operational! To use a persistent database, start your PostgreSQL service or configure DATABASE_URL in .env.\n");
  }
}

async function close() {
  if (activePool && activePool.end) {
    await activePool.end();
  }
}

module.exports = {
  get pool() { return activePool; },
  query,
  initDb,
  close,
};
