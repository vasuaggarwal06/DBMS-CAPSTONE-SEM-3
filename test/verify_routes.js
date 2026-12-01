const { newDb } = require("pg-mem");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const http = require("http");

async function runRouteTests() {
  console.log("=================================================");
  console.log(" Testing Express Routes with PostgreSQL Backend ");
  console.log("=================================================");

  // 1. Setup in-memory PostgreSQL
  const memDb = newDb();
  memDb.public.registerFunction({
    name: "current_timestamp",
    implementation: () => new Date(),
  });
  const adapter = memDb.adapters.createPg();
  const pool = new adapter.Pool();

  const db = require("../db");
  db.query = (text, params) => pool.query(text, params);

  // Apply schema
  const schemaSql = fs.readFileSync(
    path.join(__dirname, "../db/schema.sql"),
    "utf-8"
  );
  await pool.query(schemaSql);

  // Seed sample admin and student
  const Admin = require("../models/adminModel");
  const Student = require("../models/studentModel");
  const Complaint = require("../models/complaintModel");

  const admin = await Admin.create({
    name: "Pratham",
    email: "pratham@gmail.com",
    paswd: "1111",
  });
  const student = await Student.create({
    sname: "Rahul Sharma",
    sroll: 101,
    school: "SOET",
    dept: "CSE",
    email: "rahul@gmail.com",
    paswd: "1111",
  });
  const comp = await Complaint.create({
    student_id: student.id,
    complaint: "Water leakage in washroom, room no 204, 2nd Floor, Block A",
    category: "Infrastructure",
    priority: "High",
    authority: "Maintenance Department",
    status: "Pending",
    needs_manual_review: true,
  });

  // Load app (now using patched db)
  const app = require("../index.js");

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`Test server running at ${baseUrl}`);

  try {
    // 1. GET /
    console.log("Test 1: GET /");
    let res = await fetch(`${baseUrl}/`);
    assert.strictEqual(res.status, 200);
    let text = await res.text();
    assert.strictEqual(text, "home");
    console.log("✔ GET / returned 200 'home'");

    // 2. GET /login
    console.log("\nTest 2: GET /login");
    res = await fetch(`${baseUrl}/login`);
    assert.strictEqual(res.status, 200);
    text = await res.text();
    assert.ok(text.includes("Admin Login") && text.includes("User Login"));
    console.log("✔ GET /login rendered login.ejs correctly");

    // 3. POST /studentlogin - success
    console.log("\nTest 3: POST /studentlogin");
    res = await fetch(`${baseUrl}/studentlogin`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "email=rahul%40gmail.com&paswd=1111",
      redirect: "manual",
    });
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get("location"), "/dashboard");
    console.log("✔ POST /studentlogin authenticated and redirected to /dashboard");

    // 4. GET /dashboard
    console.log("\nTest 4: GET /dashboard");
    res = await fetch(`${baseUrl}/dashboard`);
    assert.strictEqual(res.status, 200);
    text = await res.text();
    assert.ok(text.includes("Rahul Sharma"));
    assert.ok(text.includes("Water leakage"));
    console.log("✔ GET /dashboard rendered student dashboard with PostgreSQL complaints");

    // 5. GET /newcomplaint
    console.log("\nTest 5: GET /newcomplaint");
    res = await fetch(
      `${baseUrl}/newcomplaint?comp=Broken+fan&room=302&floor=3rd&building=Block+B`,
      { redirect: "manual" }
    );
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get("location"), "/dashboard");

    const studentComps = await Complaint.findByStudentId(student.id);
    assert.strictEqual(studentComps.length, 2);
    const newComp = studentComps.find(c => c.complaint.includes("Broken fan"));
    assert.ok(newComp);
    console.log("✔ GET /newcomplaint created new complaint in PostgreSQL and redirected");

    // 6. POST /admindashboard - auth
    console.log("\nTest 6: POST /admindashboard login");
    res = await fetch(`${baseUrl}/admindashboard`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "email=pratham%40gmail.com&paswd=1111",
      redirect: "manual",
    });
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get("location"), "/admindashboard");
    console.log("✔ POST /admindashboard authenticated admin and redirected");

    // 7. GET /admindashboard
    console.log("\nTest 7: GET /admindashboard");
    res = await fetch(`${baseUrl}/admindashboard`);
    assert.strictEqual(res.status, 200);
    text = await res.text();
    assert.ok(text.includes("Pratham"));
    assert.ok(text.includes("Water leakage"));
    assert.ok(text.includes("Broken fan"));
    console.log("✔ GET /admindashboard rendered with aggregated complaints and stats");

    // 8. Workflow status transitions
    console.log("\nTest 8: Status transitions /status/:id/pending & /status/:id/assign");
    res = await fetch(`${baseUrl}/status/${comp.id}/pending`, { redirect: "manual" });
    assert.strictEqual(res.status, 302);
    let updated = await Complaint.findById(comp.id);
    assert.strictEqual(updated.status, "Assign");
    console.log("  Step A: /status/:id/pending -> Assign");

    res = await fetch(`${baseUrl}/status/${comp.id}/assign`, { redirect: "manual" });
    assert.strictEqual(res.status, 302);
    updated = await Complaint.findById(comp.id);
    assert.strictEqual(updated.status, "Resolved");
    console.log("  Step B: /status/:id/assign -> Resolved");

    // 9. POST /priority/:id
    console.log("\nTest 9: POST /priority/:id");
    res = await fetch(`${baseUrl}/priority/${comp.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority: "Low" }),
    });
    assert.strictEqual(res.status, 200);
    let json = await res.json();
    assert.strictEqual(json.success, true);
    updated = await Complaint.findById(comp.id);
    assert.strictEqual(updated.priority, "Low");
    assert.strictEqual(updated.needs_manual_review, false);
    console.log("✔ POST /priority/:id updated priority and set needs_manual_review = false");

    // 10. POST /authority/:id
    console.log("\nTest 10: POST /authority/:id");
    res = await fetch(`${baseUrl}/authority/${comp.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authority: "Registrar Office" }),
    });
    assert.strictEqual(res.status, 200);
    json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.authority, "Registrar Office");
    updated = await Complaint.findById(comp.id);
    assert.strictEqual(updated.authority, "Registrar Office");
    console.log("✔ POST /authority/:id updated authority successfully");

    // 11. GET /logout
    console.log("\nTest 11: GET /logout");
    res = await fetch(`${baseUrl}/logout`, { redirect: "manual" });
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get("location"), "/login");
    console.log("✔ GET /logout redirected to /login");

    console.log("\n=================================================");
    console.log(" ALL 11 ROUTE & INTEGRATION TESTS PASSED!");
    console.log("=================================================");
  } finally {
    server.close();
    await pool.end();
  }
}

runRouteTests().catch((err) => {
  console.error("Route test failed:", err);
  process.exit(1);
});

