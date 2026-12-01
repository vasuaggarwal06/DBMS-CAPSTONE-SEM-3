const { newDb } = require("pg-mem");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

async function runTests() {
  console.log("=================================================");
  console.log(" Running Comprehensive PostgreSQL Migration Tests");
  console.log("=================================================");

  // 1. Create in-memory PostgreSQL instance
  const memDb = newDb();
  // Register necessary functions if any
  memDb.public.registerFunction({
    name: "current_timestamp",
    implementation: () => new Date(),
  });

  const adapter = memDb.adapters.createPg();
  const pool = new adapter.Pool();

  // Create query runner helper matching db.js interface
  const query = (text, params) => pool.query(text, params);

  // 2. Test schema creation
  console.log("Test 1: Executing schema.sql on PostgreSQL engine...");
  const schemaSql = fs.readFileSync(
    path.join(__dirname, "../db/schema.sql"),
    "utf-8"
  );
  await pool.query(schemaSql);
  console.log("✔ Schema applied successfully (admins, students, complaints tables + indexes)");

  // 3. Test Admin Insert and Select
  console.log("\nTest 2: Admin CRUD operations...");
  const adminInsert = await query(
    `INSERT INTO admins (name, email, paswd) VALUES ($1, $2, $3) RETURNING *`,
    ["Pratham", "pratham@gmail.com", "1111"]
  );
  assert.strictEqual(adminInsert.rows.length, 1);
  assert.strictEqual(adminInsert.rows[0].email, "pratham@gmail.com");

  const adminFetch = await query(
    `SELECT * FROM admins WHERE email = $1`,
    ["pratham@gmail.com"]
  );
  assert.strictEqual(adminFetch.rows[0].name, "Pratham");
  console.log("✔ Admin creation and query verified");

  // 4. Test Student Insert and Select
  console.log("\nTest 3: Student CRUD operations...");
  const studentInsert = await query(
    `INSERT INTO students (sname, sroll, school, dept, email, paswd)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    ["Rahul Sharma", 101, "SOET", "CSE", "rahul@gmail.com", "1111"]
  );
  assert.strictEqual(studentInsert.rows.length, 1);
  const studentId = studentInsert.rows[0].id;
  assert.strictEqual(studentInsert.rows[0].sname, "Rahul Sharma");
  console.log(`✔ Student created with id: ${studentId}`);

  // 5. Test Complaint Insertion linked to Student (Foreign Key)
  console.log("\nTest 4: Complaint relational insert (Foreign Key constraint)...");
  const compInsert = await query(
    `INSERT INTO complaints (
      student_id, complaint, status, category, priority, authority,
      needs_manual_review, category_confidence, priority_confidence,
      overall_confidence, priority_badge, priority_color, ai_classified
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *`,
    [
      studentId,
      "Broken AC in lab 2, room no 201, 2nd Floor, Block C",
      "Pending",
      "Infrastructure",
      "High",
      "Maintenance Department",
      true,
      0.85,
      0.90,
      0.875,
      "High Priority",
      "red",
      true,
    ]
  );
  assert.strictEqual(compInsert.rows.length, 1);
  const complaintId = compInsert.rows[0].id;
  assert.strictEqual(compInsert.rows[0].status, "Pending");
  assert.strictEqual(compInsert.rows[0].student_id, studentId);
  console.log(`✔ Complaint created with id: ${complaintId}, foreign key linked to student ${studentId}`);

  // 6. Test Second Complaint for In-Progress (status: Assign)
  const compInsert2 = await query(
    `INSERT INTO complaints (
      student_id, complaint, status, category, priority, authority,
      needs_manual_review, category_confidence, priority_confidence,
      overall_confidence, priority_badge, priority_color, ai_classified
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *`,
    [
      studentId,
      "Hostel hot water issue, room no 105, 1st Floor, Hostel B",
      "Assign",
      "Hostel",
      "Medium",
      "Chief Warden",
      false,
      0.95,
      0.90,
      0.925,
      "Medium Priority",
      "orange",
      true,
    ]
  );
  assert.strictEqual(compInsert2.rows.length, 1);
  const complaintId2 = compInsert2.rows[0].id;

  // 7. Test Student retrieval with complaints joined
  console.log("\nTest 5: Student complaints aggregation (matching MongoDB embedded document structure)...");
  const studentComplaints = await query(
    `SELECT * FROM complaints WHERE student_id = $1 ORDER BY id DESC`,
    [studentId]
  );
  assert.strictEqual(studentComplaints.rows.length, 2);
  // Verify both complaints have _id / id compatibility
  assert.strictEqual(studentComplaints.rows[0].id, complaintId2);
  assert.strictEqual(studentComplaints.rows[1].id, complaintId);
  console.log("✔ Complaints retrieved in newest-first order matching student.complaints");

  // 8. Test Status Transitions
  console.log("\nTest 6: Workflow status transition (Pending -> Assign -> Resolved)...");
  // Step A: Move pending to Assign
  const updateAssign = await query(
    `UPDATE complaints SET status = $1 WHERE id = $2 RETURNING *`,
    ["Assign", complaintId]
  );
  assert.strictEqual(updateAssign.rows[0].status, "Assign");
  console.log("  Step A: Moved to Assign (In Progress)");

  // Step B: Move Assign to Resolved
  const updateResolved = await query(
    `UPDATE complaints SET status = $1 WHERE id = $2 RETURNING *`,
    ["Resolved", complaintId]
  );
  assert.strictEqual(updateResolved.rows[0].status, "Resolved");
  console.log("  Step B: Moved to Resolved");

  // 9. Test Admin Priority Override
  console.log("\nTest 7: Admin manual priority override...");
  const updatePri = await query(
    `UPDATE complaints
     SET priority = $1, priority_color = $2, priority_badge = $3, needs_manual_review = FALSE
     WHERE id = $4 RETURNING *`,
    ["High", "red", "High Priority", complaintId2]
  );
  assert.strictEqual(updatePri.rows[0].priority, "High");
  assert.strictEqual(updatePri.rows[0].needs_manual_review, false);
  console.log("✔ Priority override succeeded, needs_manual_review set to false");

  // 10. Test Admin Authority Override
  console.log("\nTest 8: Admin manual authority override...");
  const updateAuth = await query(
    `UPDATE complaints
     SET authority = $1, needs_manual_review = FALSE
     WHERE id = $2 RETURNING *`,
    ["Student Welfare Office", complaintId2]
  );
  assert.strictEqual(updateAuth.rows[0].authority, "Student Welfare Office");
  console.log("✔ Authority override verified");

  // 11. Test Admin Dashboard Aggregations and Filters
  console.log("\nTest 9: Admin dashboard aggregations...");
  const allCompRes = await query(
    `SELECT c.*, s.sname, s.sroll, s.email, s.dept
     FROM complaints c
     LEFT JOIN students s ON c.student_id = s.id
     ORDER BY c.id DESC`
  );
  const allComplaints = allCompRes.rows;
  assert.strictEqual(allComplaints.length, 2);

  const resolved = allComplaints.filter(c => c.status === "Resolved");
  const pending = allComplaints.filter(c => c.status === "Pending");
  const inProgress = allComplaints.filter(c => c.status !== "Pending" && c.status !== "Resolved");
  const needsReview = allComplaints.filter(c => c.needs_manual_review);
  const autoClassified = allComplaints.filter(c => !c.needs_manual_review);

  assert.strictEqual(resolved.length, 1);
  assert.strictEqual(pending.length, 0);
  assert.strictEqual(inProgress.length, 1);
  assert.strictEqual(needsReview.length, 1);
  assert.strictEqual(autoClassified.length, 1);
  console.log("✔ All Admin dashboard aggregations match expected counts!");

  // 12. Test AI Reclassify update
  console.log("\nTest 10: AI re-classification update...");
  const reclassifyRes = await query(
    `UPDATE complaints
     SET category = $1, priority = $2, authority = $3, needs_manual_review = $4,
         category_confidence = $5, priority_confidence = $6, overall_confidence = $7,
         priority_badge = $8, priority_color = $9, ai_classified = TRUE
     WHERE id = $10 RETURNING *`,
    [
      "Academic",
      "Low",
      "Dean Academic Affairs",
      false,
      0.98,
      0.95,
      0.965,
      "Low Priority",
      "green",
      complaintId2,
    ]
  );
  assert.strictEqual(reclassifyRes.rows[0].category, "Academic");
  assert.strictEqual(reclassifyRes.rows[0].priority, "Low");
  assert.strictEqual(reclassifyRes.rows[0].authority, "Dean Academic Affairs");
  assert.strictEqual(reclassifyRes.rows[0].ai_classified, true);
  console.log("✔ AI re-classification update verified");

  await pool.end();

  console.log("\n=================================================");
  console.log(" ALL 10 POSTGRESQL VERIFICATION TESTS PASSED!");
  console.log("=================================================");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});

