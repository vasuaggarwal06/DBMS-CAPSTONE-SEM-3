const db = require("../db");
const ComplaintModel = require("./complaintModel");

function formatStudent(row, complaints = []) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    sname: row.sname,
    sroll: Number(row.sroll),
    school: row.school,
    dept: row.dept,
    email: row.email,
    paswd: row.paswd,
    created_at: row.created_at,
    complaints: complaints || [],
  };
}

class StudentModel {
  static async findByEmail(email, includeComplaints = true) {
    const res = await db.query(
      "SELECT * FROM students WHERE email = $1 LIMIT 1",
      [email]
    );
    if (!res.rows[0]) return null;

    let complaints = [];
    if (includeComplaints) {
      complaints = await ComplaintModel.findByStudentId(res.rows[0].id);
    }
    return formatStudent(res.rows[0], complaints);
  }

  static async findById(id, includeComplaints = true) {
    const res = await db.query(
      "SELECT * FROM students WHERE id = $1 LIMIT 1",
      [parseInt(id, 10)]
    );
    if (!res.rows[0]) return null;

    let complaints = [];
    if (includeComplaints) {
      complaints = await ComplaintModel.findByStudentId(res.rows[0].id);
    }
    return formatStudent(res.rows[0], complaints);
  }

  static async create({ sname, sroll, school, dept, email, paswd }) {
    const res = await db.query(
      `INSERT INTO students (sname, sroll, school, dept, email, paswd)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [sname, sroll, school, dept, email, paswd]
    );
    return formatStudent(res.rows[0], []);
  }

  static async addComplaint(studentId, complaintData) {
    return ComplaintModel.create({
      ...complaintData,
      student_id: parseInt(studentId, 10),
    });
  }

  static async getAll(includeComplaints = true) {
    const res = await db.query("SELECT * FROM students ORDER BY id ASC");
    const students = [];

    for (const row of res.rows) {
      let complaints = [];
      if (includeComplaints) {
        complaints = await ComplaintModel.findByStudentId(row.id);
      }
      students.push(formatStudent(row, complaints));
    }
    return students;
  }

  // ─── Mongoose compatibility shims ──────────────────────────────────────────

  static async findOne(filter) {
    if (!filter) return null;

    if (filter.email) {
      return this.findByEmail(filter.email);
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    if (filter["complaints._id"]) {
      // Find which student owns this complaint
      const student = await ComplaintModel.findStudentByComplaintId(filter["complaints._id"]);
      if (!student) return null;
      return this.findById(student.id);
    }

    const keys = Object.keys(filter);
    if (keys.length === 0) {
      const res = await db.query("SELECT * FROM students LIMIT 1");
      if (!res.rows[0]) return null;
      return this.findById(res.rows[0].id);
    }

    const conditions = keys.map((k, i) => `${k} = $${i + 1}`).join(" AND ");
    const values = keys.map(k => filter[k]);
    const res = await db.query(`SELECT * FROM students WHERE ${conditions} LIMIT 1`, values);
    if (!res.rows[0]) return null;
    return this.findById(res.rows[0].id);
  }

  static async find() {
    return this.getAll(true);
  }

  static async findOneAndUpdate(filter, update) {
    // Handle $push: { complaints: { $each: [newComplaint] } } or { complaints: newComplaint }
    if (update && update.$push && update.$push.complaints) {
      const student = await this.findOne(filter);
      if (!student) return null;

      let items = update.$push.complaints;
      if (items.$each && Array.isArray(items.$each)) {
        items = items.$each;
      } else if (!Array.isArray(items)) {
        items = [items];
      }

      for (const comp of items) {
        await this.addComplaint(student.id, comp);
      }
      return this.findById(student.id);
    }
    return null;
  }

  static async updateOne(filter, update) {
    // Handle updates targeting a specific complaint: { "complaints._id": id }
    if (filter && filter["complaints._id"]) {
      const complaintId = parseInt(filter["complaints._id"], 10);

      if (update && update.$set) {
        const set = update.$set;
        // Check for workflow status transition: "complaints.$.status"
        if (set["complaints.$.status"]) {
          await ComplaintModel.updateStatus(complaintId, set["complaints.$.status"]);
          return { acknowledged: true, modifiedCount: 1 };
        }

        // Check for priority override
        if (set["complaints.$.priority"]) {
          await ComplaintModel.updatePriority(
            complaintId,
            set["complaints.$.priority"],
            set["complaints.$.priority_color"],
            set["complaints.$.priority_badge"]
          );
          return { acknowledged: true, modifiedCount: 1 };
        }

        // Check for reclassify fields
        if (set["complaints.$.category"]) {
          await ComplaintModel.updateAiClassification(complaintId, {
            category: set["complaints.$.category"],
            priority: set["complaints.$.priority"],
            authority: set["complaints.$.authority"],
            needs_manual_review: set["complaints.$.needs_manual_review"],
            category_confidence: set["complaints.$.category_confidence"],
            priority_confidence: set["complaints.$.priority_confidence"],
            overall_confidence: set["complaints.$.overall_confidence"],
            priority_badge: set["complaints.$.priority_badge"],
            priority_color: set["complaints.$.priority_color"],
          });
          return { acknowledged: true, modifiedCount: 1 };
        }
      }
    }
    return { acknowledged: true, modifiedCount: 0 };
  }

  static async deleteMany() {
    await db.query("DELETE FROM students");
  }

  static async insertMany(items) {
    const inserted = [];
    for (const s of items) {
      const created = await this.create(s);
      if (Array.isArray(s.complaints)) {
        for (const c of s.complaints) {
          await this.addComplaint(created.id, c);
        }
      }
      inserted.push(await this.findById(created.id));
    }
    return inserted;
  }
}

module.exports = StudentModel;

