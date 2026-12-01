/**
 * MongoDB to PostgreSQL Migration Script
 * Migrates all Admin, Student, and Complaint records from MongoDB ('caremn') to PostgreSQL.
 */
require("dotenv").config();
const { MongoClient } = require("mongodb");
const db = require("./db");
const Admin = require("./models/adminModel");
const Student = require("./models/studentModel");
const Complaint = require("./models/complaintModel");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017";
const MONGO_DB_NAME = process.env.MONGO_DB_NAME || "caremn";

async function migrate() {
  console.log("=================================================");
  console.log(" Starting Migration: MongoDB -> PostgreSQL");
  console.log("=================================================");

  let mongoClient;
  try {
    // 1. Initialize PostgreSQL schema
    console.log("1. Ensuring PostgreSQL tables exist...");
    await db.initDb();

    // 2. Connect to MongoDB
    console.log(`2. Connecting to MongoDB at ${MONGO_URI}/${MONGO_DB_NAME}...`);
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    const mongoDb = mongoClient.db(MONGO_DB_NAME);
    console.log(" Connected to MongoDB.");

    // 3. Migrate Admins
    console.log("3. Migrating Admins...");
    const adminCollection = mongoDb.collection("admins");
    const mongoAdmins = await adminCollection.find({}).toArray();
    console.log(`   Found ${mongoAdmins.length} admin document(s) in MongoDB.`);

    let migratedAdmins = 0;
    for (const admin of mongoAdmins) {
      const existing = await Admin.findByEmail(admin.email);
      if (!existing) {
        await Admin.create({
          name: admin.name || "Admin",
          email: admin.email,
          paswd: admin.paswd,
        });
        migratedAdmins++;
      }
    }
    console.log(`   Migrated ${migratedAdmins} new admin(s) into PostgreSQL.`);

    // 4. Migrate Students & Complaints
    console.log("4. Migrating Students & Complaints...");
    const studentCollection = mongoDb.collection("students");
    const mongoStudents = await studentCollection.find({}).toArray();
    console.log(`   Found ${mongoStudents.length} student document(s) in MongoDB.`);

    let migratedStudents = 0;
    let migratedComplaints = 0;

    for (const student of mongoStudents) {
      let pgStudent = await Student.findByEmail(student.email, false);
      if (!pgStudent) {
        pgStudent = await Student.create({
          sname: student.sname || "Student",
          sroll: student.sroll || 0,
          school: student.school || "",
          dept: student.dept || "",
          email: student.email,
          paswd: student.paswd,
        });
        migratedStudents++;
      }

      const complaints = student.complaints || [];
      for (const comp of complaints) {
        await Complaint.create({
          student_id: pgStudent.id,
          complaint: comp.complaint || "",
          status: comp.status || "Pending",
          category: comp.category || "Uncategorized",
          priority: comp.priority || "Medium",
          authority: comp.authority || "Admin Office",
          needs_manual_review: comp.needs_manual_review !== undefined ? comp.needs_manual_review : true,
          category_confidence: comp.category_confidence || 0,
          priority_confidence: comp.priority_confidence || 0,
          overall_confidence: comp.overall_confidence || 0,
          priority_badge: comp.priority_badge || "Medium Priority",
          priority_color: comp.priority_color || "orange",
          ai_classified: Boolean(comp.ai_classified),
        });
        migratedComplaints++;
      }
    }

    console.log(`   Migrated ${migratedStudents} new student(s) into PostgreSQL.`);
    console.log(`   Migrated ${migratedComplaints} complaint(s) into PostgreSQL.`);

    console.log("=================================================");
    console.log(" Migration Complete!");
    console.log(` Summary: ${migratedAdmins} admins, ${migratedStudents} students, ${migratedComplaints} complaints migrated.`);
    console.log("=================================================");
  } catch (err) {
    console.error("Migration error:", err.message);
    console.log("\nIf MongoDB is empty or offline, you can run the PostgreSQL seed script:");
    console.log("  node init/seedPg.js\n");
  } finally {
    if (mongoClient) {
      await mongoClient.close();
    }
    await db.close();
  }
}

if (require.main === module) {
  migrate();
}

module.exports = migrate;

