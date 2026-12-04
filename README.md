# Care Mangalam / Fixora - PostgreSQL Migration

This project has been completely converted from **MongoDB (Mongoose)** to a **relational PostgreSQL** backend while preserving 100% feature parity.

---

## 🚀 Key Improvements & Architecture

1. **Relational Schema Design (`db/schema.sql`)**:
   - `students`: Stores student information (`id`, `sname`, `sroll`, `school`, `dept`, `email`, `paswd`, `created_at`).
   - `admins`: Stores administrative user credentials (`id`, `name`, `email`, `paswd`, `created_at`).
   - `complaints`: Normalized relational table linked to `students` via foreign key `student_id` with `ON DELETE CASCADE`. Stores full AI classification data (`category`, `priority`, `authority`, `needs_manual_review`, confidence scores, badges, colors, status).
   - High-performance indexes on `email`, `student_id`, `status`, `needs_manual_review`, and `created_at DESC`.

2. **Database Connection Layer (`db/index.js`)**:
   - Built on `pg` (node-postgres) with connection pooling.
   - Configurable via `DATABASE_URL` or standard discrete environment variables (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`).
   - Automated schema execution: automatically runs `db/schema.sql` on startup if tables do not exist yet.

3. **Data Access Models (`models/`)**:
   - `adminModel.js`: Async querying, authentication, and Mongoose compatibility shims.
   - `studentModel.js`: Student queries, complaints relation aggregation, and Mongoose compatibility shims (`findOne`, `find`, `findOneAndUpdate` with `$push`, `updateOne`).
   - `complaintModel.js`: Complaint CRUD, status transitions (`Pending` -> `Assign` -> `Resolved`), priority updates, authority updates, and AI reclassification.
   - Guaranteed backward compatibility: all records expose both `id` and `_id` so frontend EJS views and browser scripts require zero changes.

4. **Zero-Downtime Migration Tool (`migrateMongoToPg.js`)**:
   - Connects to your MongoDB instance (`caremn`) and PostgreSQL instance.
   - Automatically migrates all existing admins, students, and nested complaints into their respective PostgreSQL tables without data loss.

5. **Sample Seed Script (`init/seedPg.js`)**:
   - Populates initial admins (Pratham, Chirag, Vasu) and students (Rahul, Priya, Aman) with sample complaints for quick local setup and testing.

---

## 🛠 Configuration (`.env`)

Create or edit `.env` in `care mangalam`:

```env
PORT=8080
FLASK_URL=http://127.0.0.1:5001

# PostgreSQL Configuration
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=caremn
PGUSER=postgres
PGPASSWORD=postgres

# Alternatively, use a complete connection string:
# DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/caremn

# Migration Source Settings (Used only for migrateMongoToPg.js)
MONGO_URI=mongodb://127.0.0.1:27017
MONGO_DB_NAME=caremn
```

---

## 📋 Available Commands

### 1. Run Verification Tests

Runs the full automated test suite (schema tests, model compatibility tests, and HTTP route integration tests):

```bash
npm test
```

### 2. Seed Default Database

Initializes PostgreSQL tables and inserts sample students, admins, and complaints:

```bash
npm run seed
```

### 3. Migrate from MongoDB to PostgreSQL

Transfers all existing documents and embedded complaints from MongoDB into PostgreSQL:

```bash
npm run migrate
```

### 4. Start the Application

Starts the Express server on port 8080 (or `PORT` from `.env`):

```bash
npm start
```

---

## 🧪 Verified Features

- **Student Authentication & Dashboard**: Login with email/password, view submitted complaints, real-time status badges (`Pending`, `Assign`, `Resolved`).
- **Register New Complaint**: Submits issue details, calls Flask AI classifier (if online), auto-assigns or flags for manual review, stores relational complaint record.
- **Admin Authentication & Dashboard**: Admin login, summary statistics (Total, Pending, In Progress, Resolved, Needs Review), category filter, priority filter, dual-tab priority management.
- **Workflow Status Transitions**: `Pending` -> `Assign` -> `Resolved`.
- **Manual Priority & Department Override**: Allows admins to adjust priorities and assigned authorities directly from the dashboard.
- **AI Re-Classification**: Admin button triggers NLP re-classification and updates PostgreSQL records seamlessly.


$$Deployed Link: $$
