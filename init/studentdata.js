const Student = require("../models/studentModel");
const Complaint = require("../models/complaintModel");
const db = require("../db");

const sampleStudents = [
  {
    sname: "Rahul Sharma",
    sroll: 101,
    school: "SOET",
    dept: "CSE",
    email: "rahul@gmail.com",
    paswd: "1111",
    complaints: []
  },
  {
    sname: "Priya Verma",
    sroll: 102,
    school: "SOET",
    dept: "IT",
    email: "priya@gmail.com",
    paswd: "2222",
    complaints: []
  },
  {
    sname: "Aman Gupta",
    sroll: 103,
    school: "SOET",
    dept: "AI",
    email: "aman@gmail.com",
    paswd: "3333",
    complaints: []
  }
];

async function seedStudents() {
  await db.initDb();
  for (const s of sampleStudents) {
    const existing = await Student.findByEmail(s.email);
    if (!existing) {
      await Student.create(s);
      console.log(`Student inserted: ${s.email}`);
    }
  }
  console.log("Students insertion completed.");
}

// seedStudents();

module.exports = Student;
