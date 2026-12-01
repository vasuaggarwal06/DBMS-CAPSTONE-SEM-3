const Admin = require("../models/adminModel");
const db = require("../db");

const sampleData = [
  { name: "Pratham", email: "pratham@gmail.com", paswd: "1111" },
  { name: "Chirag Virdi", email: "chirag@gmail.com", paswd: "2222" },
  { name: "Vasu Aggarwal", email: "vasu@gmail.com", paswd: "3333" },
];

async function seedAdmins() {
  await db.initDb();
  for (const item of sampleData) {
    const existing = await Admin.findByEmail(item.email);
    if (!existing) {
      await Admin.create(item);
      console.log(`Admin inserted: ${item.email}`);
    }
  }
}

// seedAdmins();

module.exports = Admin;
