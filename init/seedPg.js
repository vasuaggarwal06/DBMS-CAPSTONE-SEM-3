const db = require("../db");
const Admin = require("../models/adminModel");
const Student = require("../models/studentModel");
const Complaint = require("../models/complaintModel");

const sampleAdmins = [
  { name: "Pratham", email: "pratham@gmail.com", paswd: "1111" },
  { name: "Chirag Virdi", email: "chirag@gmail.com", paswd: "2222" },
  { name: "Vasu Aggarwal", email: "vasu@gmail.com", paswd: "3333" },
];

const sampleStudents = [
  {
    sname: "Rahul Sharma",
    sroll: 101,
    school: "SOET",
    dept: "CSE",
    email: "rahul@gmail.com",
    paswd: "1111",
    complaints: [
      {
        complaint: "Water leakage in washroom, room no 204, 2nd Floor, Block A",
        category: "Infrastructure",
        priority: "High",
        authority: "Maintenance Department",
        status: "Pending",
        needs_manual_review: true,
        category_confidence: 0.72,
        priority_confidence: 0.85,
        overall_confidence: 0.785,
        priority_badge: "High Priority",
        priority_color: "red",
        ai_classified: true,
      },
      {
        complaint: "Wi-Fi not working properly in computer lab 3, 1st Floor, Block B",
        category: "Infrastructure",
        priority: "Medium",
        authority: "Maintenance Department",
        status: "Assign",
        needs_manual_review: false,
        category_confidence: 0.91,
        priority_confidence: 0.88,
        overall_confidence: 0.895,
        priority_badge: "Medium Priority",
        priority_color: "orange",
        ai_classified: true,
      }
    ],
  },
  {
    sname: "Priya Verma",
    sroll: 102,
    school: "SOET",
    dept: "IT",
    email: "priya@gmail.com",
    paswd: "2222",
    complaints: [
      {
        complaint: "Semester examination hall ticket issue, room no 101, Ground Floor, Admin Block",
        category: "Examination",
        priority: "High",
        authority: "Examination Controller",
        status: "Resolved",
        needs_manual_review: false,
        category_confidence: 0.95,
        priority_confidence: 0.92,
        overall_confidence: 0.935,
        priority_badge: "High Priority",
        priority_color: "red",
        ai_classified: true,
      }
    ],
  },
  {
    sname: "Aman Gupta",
    sroll: 103,
    school: "SOET",
    dept: "AI",
    email: "aman@gmail.com",
    paswd: "3333",
    complaints: [],
  },
];

async function seedDatabase() {
  try {
    console.log("Initializing PostgreSQL schema...");
    await db.initDb();

    console.log("Checking existing admins and students...");
    for (const a of sampleAdmins) {
      const existing = await Admin.findByEmail(a.email);
      if (!existing) {
        await Admin.create(a);
        console.log(`Created admin: ${a.name} (${a.email})`);
      } else {
        console.log(`Admin already exists: ${a.email}`);
      }
    }

    for (const s of sampleStudents) {
      const existing = await Student.findByEmail(s.email);
      let studentId;
      if (!existing) {
        const created = await Student.create({
          sname: s.sname,
          sroll: s.sroll,
          school: s.school,
          dept: s.dept,
          email: s.email,
          paswd: s.paswd,
        });
        studentId = created.id;
        console.log(`Created student: ${s.sname} (${s.email})`);
      } else {
        studentId = existing.id;
        console.log(`Student already exists: ${s.email}`);
      }

      // Add sample complaints if student has none
      const existingComplaints = await Complaint.findByStudentId(studentId);
      if (existingComplaints.length === 0 && s.complaints && s.complaints.length > 0) {
        for (const c of s.complaints) {
          await Complaint.create({ ...c, student_id: studentId });
        }
        console.log(`Inserted ${s.complaints.length} complaints for student ID ${studentId}`);
      }
    }

    console.log("PostgreSQL seeding completed successfully!");
  } catch (err) {
    console.error("Seeding failed:", err);
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;

