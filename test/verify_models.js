const { newDb } = require("pg-mem");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

async function runModelTests() {
  console.log("=================================================");
  console.log(" Testing Models and Mongoose Compatibility Layer ");
  console.log("=================================================");

  const memDb = newDb();
  memDb.public.registerFunction({
    name: "current_timestamp",
    implementation: () => new Date(),
  });

  const adapter = memDb.adapters.createPg();
  const pool = new adapter.Pool();

  const db = require("../db");
  // Monkey-patch db.query to use memDb pool
  db.query = (text, params) => pool.query(text, params);

  // Apply schema
  const schemaSql = fs.readFileSync(
    path.join(__dirname, "../db/schema.sql"),
    "utf-8"
  );
  await pool.query(schemaSql);

  const Admin = require("../models/adminModel");
  const Student = require("../models/studentModel");
  const Complaint = require("../models/complaintModel");

  // 1. Test Admin Model
  console.log("Test 1: AdminModel methods...");
  const admin = await Admin.create({
    name: "Test Admin",
    email: "admin@test.com",
    paswd: "pass123",
  });
  assert.strictEqual(admin.name, "Test Admin");
  assert.strictEqual(admin.email, "admin@test.com");
  assert.strictEqual(admin._id, admin.id); // check _id compatibility

  const foundAdmin = await Admin.findByEmail("admin@test.com");
  assert.strictEqual(foundAdmin.id, admin.id);

  // Test Mongoose findOne shim
  const shimAdmin = await Admin.findOne({ email: "admin@test.com" });
  assert.strictEqual(shimAdmin.name, "Test Admin");
  console.log("✔ AdminModel and Mongoose findOne shim verified");

  // 2. Test Student Model
  console.log("\nTest 2: StudentModel methods...");
  const student = await Student.create({
    sname: "Alice Smith",
    sroll: 201,
    school: "SOET",
    dept: "CSE",
    email: "alice@test.com",
    paswd: "alice123",
  });
  assert.strictEqual(student.sname, "Alice Smith");
  assert.strictEqual(student._id, student.id);
  assert.deepStrictEqual(student.complaints, []);

  // 3. Test adding complaints via StudentModel.addComplaint and findByEmail
  console.log("\nTest 3: StudentModel.addComplaint and complaints relation...");
  const comp1 = await Student.addComplaint(student.id, {
    complaint: "Projector not working in room 301, 3rd Floor, Block A",
    category: "Infrastructure",
    priority: "Medium",
    authority: "Maintenance Department",
    status: "Pending",
    needs_manual_review: true,
  });
  assert.strictEqual(comp1.complaint, "Projector not working in room 301, 3rd Floor, Block A");
  assert.strictEqual(comp1.student_id, student.id);
  assert.strictEqual(comp1._id, comp1.id);

  const studentWithComps = await Student.findByEmail("alice@test.com");
  assert.strictEqual(studentWithComps.complaints.length, 1);
  assert.strictEqual(studentWithComps.complaints[0].id, comp1.id);
  assert.strictEqual(studentWithComps.complaints[0]._id, comp1.id);
  console.log("✔ Complaints relation correctly populates student.complaints with _id");

  // 4. Test Mongoose findOneAndUpdate with $push
  console.log("\nTest 4: Mongoose findOneAndUpdate with $push shim...");
  await Student.findOneAndUpdate(
    { _id: student.id },
    {
      $push: {
        complaints: {
          $each: [
            {
              complaint: "Library card issue, Ground Floor, Library",
              category: "Administrative",
              priority: "Low",
              authority: "Registrar Office",
              status: "Assign",
              needs_manual_review: false,
            },
          ],
        },
      },
    }
  );

  const refreshedStudent = await Student.findByEmail("alice@test.com");
  assert.strictEqual(refreshedStudent.complaints.length, 2);
  console.log("✔ findOneAndUpdate $push successfully pushed complaint");

  // 5. Test Mongoose updateOne with "complaints._id" and "complaints.$.status"
  console.log("\nTest 5: Mongoose updateOne status transition shim...");
  await Student.updateOne(
    { "complaints._id": comp1.id },
    { $set: { "complaints.$.status": "Assign" } }
  );

  let updatedComp = await Complaint.findById(comp1.id);
  assert.strictEqual(updatedComp.status, "Assign");

  await Student.updateOne(
    { "complaints._id": comp1.id },
    { $set: { "complaints.$.status": "Resolved" } }
  );
  updatedComp = await Complaint.findById(comp1.id);
  assert.strictEqual(updatedComp.status, "Resolved");
  console.log("✔ updateOne status transitions verified");

  // 6. Test ComplaintModel.findStudentByComplaintId
  console.log("\nTest 6: Finding owner student by complaint ID...");
  const owner = await Complaint.findStudentByComplaintId(comp1.id);
  assert.strictEqual(owner.email, "alice@test.com");
  assert.strictEqual(owner.sname, "Alice Smith");
  console.log("✔ Owner student correctly retrieved by complaint ID");

  // 7. Test ComplaintModel.getAll for Admin Dashboard
  console.log("\nTest 7: ComplaintModel.getAll() for Admin Dashboard...");
  const allComps = await Complaint.getAll();
  assert.strictEqual(allComps.length, 2);
  // Verify student joined attributes
  assert.strictEqual(allComps[0].sname, "Alice Smith");
  assert.strictEqual(allComps[1].sname, "Alice Smith");
  console.log("✔ All complaints fetched with joined student information");

  // 8. Test Priority override & Authority override
  console.log("\nTest 8: Priority and Authority update methods...");
  await Complaint.updatePriority(comp1.id, "High", "red", "High Priority");
  const compAfterPri = await Complaint.findById(comp1.id);
  assert.strictEqual(compAfterPri.priority, "High");
  assert.strictEqual(compAfterPri.priority_color, "red");
  assert.strictEqual(compAfterPri.needs_manual_review, false);

  await Complaint.updateAuthority(comp1.id, "Dean Academic Affairs");
  const compAfterAuth = await Complaint.findById(comp1.id);
  assert.strictEqual(compAfterAuth.authority, "Dean Academic Affairs");
  assert.strictEqual(compAfterAuth.needs_manual_review, false);
  console.log("✔ Priority & Authority update methods verified");

  // 9. Test AI Reclassify update
  console.log("\nTest 9: AI Reclassification update method...");
  await Complaint.updateAiClassification(comp1.id, {
    category: "Academic",
    priority: "Low",
    authority: "Dean Academic Affairs",
    needs_manual_review: false,
    category_confidence: 0.99,
    priority_confidence: 0.94,
    overall_confidence: 0.965,
    priority_badge: "Low Priority",
    priority_color: "green",
  });
  const compAfterAi = await Complaint.findById(comp1.id);
  assert.strictEqual(compAfterAi.category, "Academic");
  assert.strictEqual(compAfterAi.priority, "Low");
  assert.strictEqual(compAfterAi.ai_classified, true);
  assert.strictEqual(compAfterAi.overall_confidence, 0.965);
  console.log("✔ AI Reclassification update verified");

  await pool.end();

  console.log("\n=================================================");
  console.log(" ALL MODEL & COMPATIBILITY TESTS PASSED!");
  console.log("=================================================");
}

runModelTests().catch((err) => {
  console.error("Model test failed:", err);
  process.exit(1);
});

