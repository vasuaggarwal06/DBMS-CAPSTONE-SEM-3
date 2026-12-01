const db = require("../db");

function formatAdmin(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    email: row.email,
    paswd: row.paswd,
    created_at: row.created_at,
  };
}

class AdminModel {
  static async findByEmail(email) {
    const res = await db.query(
      "SELECT * FROM admins WHERE email = $1 LIMIT 1",
      [email]
    );
    return formatAdmin(res.rows[0]);
  }

  static async findById(id) {
    const res = await db.query(
      "SELECT * FROM admins WHERE id = $1 LIMIT 1",
      [id]
    );
    return formatAdmin(res.rows[0]);
  }

  static async create({ name, email, paswd }) {
    const res = await db.query(
      `INSERT INTO admins (name, email, paswd)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, email, paswd]
    );
    return formatAdmin(res.rows[0]);
  }

  static async getAll() {
    const res = await db.query("SELECT * FROM admins ORDER BY id ASC");
    return res.rows.map(formatAdmin);
  }

  // Mongoose compatibility shim for `Admin.findOne({ email })`
  static async findOne(filter) {
    if (filter.email) {
      return this.findByEmail(filter.email);
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    const keys = Object.keys(filter);
    if (keys.length === 0) {
      const res = await db.query("SELECT * FROM admins LIMIT 1");
      return formatAdmin(res.rows[0]);
    }
    const conditions = keys.map((k, i) => `${k} = $${i + 1}`).join(" AND ");
    const values = keys.map(k => filter[k]);
    const res = await db.query(`SELECT * FROM admins WHERE ${conditions} LIMIT 1`, values);
    return formatAdmin(res.rows[0]);
  }

  // Mongoose compatibility shim for `Admin.find()`
  static async find() {
    return this.getAll();
  }

  // Mongoose compatibility shim for `Admin.insertMany(data)`
  static async insertMany(items) {
    const inserted = [];
    for (const item of items) {
      inserted.push(await this.create(item));
    }
    return inserted;
  }
}

module.exports = AdminModel;

