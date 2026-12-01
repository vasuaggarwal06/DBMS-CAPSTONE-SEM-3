const db = require("../db");

function formatComplaint(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    student_id: row.student_id,
    complaint: row.complaint,
    status: row.status || "Pending",
    category: row.category || "Uncategorized",
    priority: row.priority || "Medium",
    authority: row.authority || "Admin Office",
    needs_manual_review: Boolean(row.needs_manual_review),
    category_confidence: parseFloat(row.category_confidence) || 0,
    priority_confidence: parseFloat(row.priority_confidence) || 0,
    overall_confidence: parseFloat(row.overall_confidence) || 0,
    priority_badge: row.priority_badge || "Medium Priority",
    priority_color: row.priority_color || "orange",
    ai_classified: Boolean(row.ai_classified),
    created_at: row.created_at,
    // Optional joined student details if available:
    sname: row.sname || null,
    sroll: row.sroll !== undefined ? Number(row.sroll) : null,
    email: row.email || null,
    dept: row.dept || null,
  };
}

class ComplaintModel {
  static format(row) {
    return formatComplaint(row);
  }

  static async create(data) {
    const {
      student_id,
      complaint,
      status = "Pending",
      category = "Uncategorized",
      priority = "Medium",
      authority = "Admin Office",
      needs_manual_review = true,
      category_confidence = 0,
      priority_confidence = 0,
      overall_confidence = 0,
      priority_badge = "Medium Priority",
      priority_color = "orange",
      ai_classified = false,
    } = data;

    const res = await db.query(
      `INSERT INTO complaints (
        student_id, complaint, status, category, priority, authority,
        needs_manual_review, category_confidence, priority_confidence,
        overall_confidence, priority_badge, priority_color, ai_classified
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        student_id,
        complaint,
        status,
        category,
        priority,
        authority,
        needs_manual_review,
        category_confidence,
        priority_confidence,
        overall_confidence,
        priority_badge,
        priority_color,
        ai_classified,
      ]
    );

    return formatComplaint(res.rows[0]);
  }

  static async findById(id) {
    const res = await db.query(
      `SELECT c.*, s.sname, s.sroll, s.email, s.dept
       FROM complaints c
       LEFT JOIN students s ON c.student_id = s.id
       WHERE c.id = $1 LIMIT 1`,
      [parseInt(id, 10)]
    );
    return formatComplaint(res.rows[0]);
  }

  static async findByStudentId(studentId) {
    const res = await db.query(
      "SELECT * FROM complaints WHERE student_id = $1 ORDER BY id DESC",
      [parseInt(studentId, 10)]
    );
    return res.rows.map(formatComplaint);
  }

  static async getAll() {
    const res = await db.query(
      `SELECT c.*, s.sname, s.sroll, s.email, s.dept
       FROM complaints c
       LEFT JOIN students s ON c.student_id = s.id
       ORDER BY c.id DESC`
    );
    return res.rows.map(formatComplaint);
  }

  static async updateStatus(id, newStatus) {
    const res = await db.query(
      `UPDATE complaints
       SET status = $1
       WHERE id = $2
       RETURNING *`,
      [newStatus, parseInt(id, 10)]
    );
    return formatComplaint(res.rows[0]);
  }

  static async updatePriority(id, priority, priorityColor, priorityBadge) {
    const colors = { High: "red", Medium: "orange", Low: "green" };
    const badges = { High: "High Priority", Medium: "Medium Priority", Low: "Low Priority" };

    const color = priorityColor || colors[priority] || "orange";
    const badge = priorityBadge || badges[priority] || `${priority} Priority`;

    const res = await db.query(
      `UPDATE complaints
       SET priority = $1,
           priority_color = $2,
           priority_badge = $3,
           needs_manual_review = FALSE
       WHERE id = $4
       RETURNING *`,
      [priority, color, badge, parseInt(id, 10)]
    );
    return formatComplaint(res.rows[0]);
  }

  static async updateAuthority(id, authority, category = null) {
    let queryText = `
      UPDATE complaints
      SET authority = $1,
          needs_manual_review = FALSE
    `;
    const params = [authority, parseInt(id, 10)];

    if (category) {
      queryText += `, category = $3 WHERE id = $2 RETURNING *`;
      params.splice(1, 0, category); // params: [authority, category, id]
      const res = await db.query(
        `UPDATE complaints
         SET authority = $1,
             category = $2,
             needs_manual_review = FALSE
         WHERE id = $3
         RETURNING *`,
        [authority, category, parseInt(id, 10)]
      );
      return formatComplaint(res.rows[0]);
    } else {
      queryText += ` WHERE id = $2 RETURNING *`;
      const res = await db.query(queryText, params);
      return formatComplaint(res.rows[0]);
    }
  }

  static async updateAiClassification(id, aiData) {
    const res = await db.query(
      `UPDATE complaints
       SET category = $1,
           priority = $2,
           authority = $3,
           needs_manual_review = $4,
           category_confidence = $5,
           priority_confidence = $6,
           overall_confidence = $7,
           priority_badge = $8,
           priority_color = $9,
           ai_classified = TRUE
       WHERE id = $10
       RETURNING *`,
      [
        aiData.category || "Uncategorized",
        aiData.priority || "Medium",
        aiData.authority || "Admin Office",
        Boolean(aiData.needs_manual_review),
        parseFloat(aiData.category_confidence) || 0,
        parseFloat(aiData.priority_confidence) || 0,
        parseFloat(aiData.overall_confidence) || 0,
        aiData.priority_badge || `${aiData.priority || "Medium"} Priority`,
        aiData.priority_color || "orange",
        parseInt(id, 10),
      ]
    );
    return formatComplaint(res.rows[0]);
  }

  static async findStudentByComplaintId(complaintId) {
    const res = await db.query(
      `SELECT s.*
       FROM students s
       INNER JOIN complaints c ON c.student_id = s.id
       WHERE c.id = $1 LIMIT 1`,
      [parseInt(complaintId, 10)]
    );
    if (!res.rows[0]) return null;
    const s = res.rows[0];
    return {
      _id: s.id,
      id: s.id,
      sname: s.sname,
      sroll: s.sroll,
      school: s.school,
      dept: s.dept,
      email: s.email,
      paswd: s.paswd,
    };
  }
}

module.exports = ComplaintModel;

