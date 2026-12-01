require("dotenv").config();
const express = require("express");
const app = express();
const path = require("path");
const methodoverride = require("method-override");

const db = require("./db");
const Student = require("./models/studentModel");
const Admin = require("./models/adminModel");
const Complaint = require("./models/complaintModel");

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(methodoverride("_method"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const FLASK_URL = process.env.FLASK_URL || "http://127.0.0.1:5001";
const PORT = process.env.PORT || 8080;

// ─── AI Classification helper ─────────────────────────────────────────────────
async function classifyComplaint(complaintText, studentObj) {
  try {
    const response = await fetch(`${FLASK_URL}/classify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        complaint: complaintText,
        student_name: studentObj?.sname || "Student",
        student_id: String(studentObj?.sroll || 0),
        department: studentObj?.dept || "General",
        email: studentObj?.email || "student@example.com",
      }),
    });

    const data = await response.json();
    console.log("AI RESPONSE:", data);

    if (!data.success) return null;
    return data;
  } catch (err) {
    console.error("Flask classify error:", err.message);
    return null;
  }
}

// ─── PostgreSQL Database Initialization ─────────────────────────────────────────
async function init() {
  try {
    await db.initDb();
    console.log("PostgreSQL DB connected and initialized");
  } catch (err) {
    console.error("PostgreSQL DB connection error:", err.message);
  }
}

if (require.main === module) {
  init().then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  });
}

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get("/", (req, res) => res.send("home"));

app.get("/login", (req, res) => res.render("login.ejs"));

let student = null;

app.post("/studentlogin", async (req, res) => {
  const { email, paswd } = req.body;

  try {
    const found = await Student.findByEmail(email);

    if (!found) {
      console.log("No user found");
      return res.redirect("/login");
    }

    if (paswd !== found.paswd) {
      console.log("Wrong password");
      return res.redirect("/login");
    }

    student = found;
    res.redirect("/dashboard");
  } catch (err) {
    console.error("Student login error:", err);
    res.redirect("/login");
  }
});

app.get("/dashboard", async (req, res) => {
  try {
    if (!student || !student.email) {
      return res.redirect("/login");
    }
    student = await Student.findByEmail(student.email);
    if (!student) {
      return res.redirect("/login");
    }
    res.render("studentDashboard.ejs", { student });
  } catch (err) {
    console.error("Dashboard error:", err);
    res.redirect("/login");
  }
});

// ─── New complaint: classify on submit ───────────────────────────────────────
app.get("/newcomplaint", async (req, res) => {
  if (!student || !student.id) {
    return res.redirect("/login");
  }

  const { comp, room, building, floor } = req.query;
  const complaintText = `${comp}, room no ${room}, ${floor} Floor, ${building}`;

  try {
    const ai = await classifyComplaint(complaintText, student);
    const newComplaint = {
      student_id: student.id,
      complaint: complaintText,

      category: ai?.category || "Uncategorized",
      priority: ai?.priority || "Medium",
      authority: ai?.authority || "Admin Office",

      // AUTO ASSIGN HERE
      status: ai?.needs_manual_review ? "Pending" : "Assign",

      needs_manual_review: ai?.needs_manual_review ?? true,

      category_confidence: ai?.category_confidence || 0,
      priority_confidence: ai?.priority_confidence || 0,
      overall_confidence: ai?.overall_confidence || 0,

      priority_badge: ai?.priority_badge || "Medium Priority",
      priority_color: ai?.priority_color || "orange",

      ai_classified: !!ai,
    };

    await Complaint.create(newComplaint);
    res.redirect("/dashboard");
  } catch (err) {
    console.error("New complaint error:", err);
    res.redirect("/login");
  }
});

// ─── Admin auth ───────────────────────────────────────────────────────────────
app.get("/admin", (req, res) => res.render("login.ejs"));

let admin = null;

app.post("/admindashboard", async (req, res) => {
  try {
    const { email, paswd } = req.body;
    admin = await Admin.findByEmail(email);

    if (admin && paswd === admin.paswd) {
      res.redirect("/admindashboard");
    } else {
      console.log("Admin authentication failed");
      res.redirect("/login");
    }
  } catch (err) {
    console.error("Admin login error:", err);
    res.redirect("/login");
  }
});

app.get("/admindashboard", async (req, res) => {
  try {
    if (!admin || !admin.email) {
      return res.redirect("/login");
    }
    admin = await Admin.findByEmail(admin.email);
    if (!admin) {
      return res.redirect("/login");
    }

    const allComplaints = await Complaint.getAll();

    const resolvedComplaints = allComplaints.filter((c) => c.status === "Resolved");
    const pendingComplaints = allComplaints.filter((c) => c.status === "Pending");
    const inprogressConplaints = allComplaints.filter(
      (c) => c.status !== "Pending" && c.status !== "Resolved"
    );
    const manualReviewComplaints = allComplaints.filter((c) => c.needs_manual_review);
    const autoComplaints = allComplaints.filter((c) => !c.needs_manual_review);

    res.render("admindashboard.ejs", {
      admin,
      allComplaints,
      pendingComplaints,
      resolvedComplaints,
      inprogressConplaints,
      manualReviewComplaints,
      autoComplaints,
    });
  } catch (err) {
    console.error("Admin dashboard error:", err);
    res.redirect("/login");
  }
});

// ─── Workflow status transitions ──────────────────────────────────────────────
app.get("/status/:id/pending", async (req, res) => {
  try {
    await Complaint.updateStatus(req.params.id, "Assign");
    res.redirect("/admindashboard");
  } catch (err) {
    console.error("Status update error:", err);
    res.redirect("/login");
  }
});

app.get("/status/:id/assign", async (req, res) => {
  try {
    await Complaint.updateStatus(req.params.id, "Resolved");
    res.redirect("/admindashboard");
  } catch (err) {
    console.error("Status update error:", err);
    res.redirect("/login");
  }
});

app.get("/status/:id/Resolved", (req, res) => res.redirect("/admindashboard"));

// ─── Admin re-classify: look up student + call Flask ─────────────────────────
app.post("/reclassify/:id", async (req, res) => {
  try {
    const { id } = req.params;

    // Find complaint
    const comp = await Complaint.findById(id);
    if (!comp) {
      return res.status(404).json({ success: false, error: "Complaint not found" });
    }

    // Find which student owns this complaint
    const studentDoc = await Complaint.findStudentByComplaintId(id);
    const complaintText = comp.complaint || req.body.complaintText || "";

    const ai = await classifyComplaint(complaintText, studentDoc || student);

    if (!ai) {
      return res.status(502).json({ success: false, error: "AI service unavailable" });
    }

    await Complaint.updateAiClassification(id, ai);
    res.json({ success: true, ...ai });
  } catch (err) {
    console.error("Reclassify error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Admin manual priority override ──────────────────────────────────────────
app.post("/priority/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { priority } = req.body;

    const colors = { High: "red", Medium: "orange", Low: "green" };
    const badges = {
      High: "High Priority",
      Medium: "Medium Priority",
      Low: "Low Priority",
    };

    await Complaint.updatePriority(
      id,
      priority,
      colors[priority] || "orange",
      badges[priority] || `${priority} Priority`
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Priority update error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Admin manual authority / department override ────────────────────────────
app.post("/authority/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { authority } = req.body;

    await Complaint.updateAuthority(id, authority);
    res.json({ success: true, authority });
  } catch (err) {
    console.error("Authority update error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Logout ───────────────────────────────────────────────────────────────────
app.get("/logout", (req, res) => {
  student = null;
  admin = null;
  res.redirect("/login");
});

module.exports = app;
