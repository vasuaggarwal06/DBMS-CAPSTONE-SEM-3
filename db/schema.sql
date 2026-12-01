-- =============================================================================
-- PostgreSQL Schema for Care Mangalam / Fixora Grievance Management System
-- Converted from MongoDB / Mongoose collections (Student, Admin, Complaints)
-- =============================================================================

-- 1. Admins Table
CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    paswd VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Students Table
CREATE TABLE IF NOT EXISTS students (
    id SERIAL PRIMARY KEY,
    sname VARCHAR(255) NOT NULL,
    sroll BIGINT NOT NULL,
    school VARCHAR(255),
    dept VARCHAR(255),
    email VARCHAR(255) UNIQUE NOT NULL,
    paswd VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Complaints Table (Normalized relational table linked to students)
CREATE TABLE IF NOT EXISTS complaints (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    complaint TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'Pending',
    category VARCHAR(100) DEFAULT 'Uncategorized',
    priority VARCHAR(50) DEFAULT 'Medium',
    authority VARCHAR(255) DEFAULT 'Admin Office',
    needs_manual_review BOOLEAN DEFAULT TRUE,
    category_confidence NUMERIC(6, 4) DEFAULT 0,
    priority_confidence NUMERIC(6, 4) DEFAULT 0,
    overall_confidence NUMERIC(6, 4) DEFAULT 0,
    priority_badge VARCHAR(100) DEFAULT 'Medium Priority',
    priority_color VARCHAR(50) DEFAULT 'orange',
    ai_classified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for optimal lookup and dashboard sorting performance
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);
CREATE INDEX IF NOT EXISTS idx_students_email ON students(email);
CREATE INDEX IF NOT EXISTS idx_complaints_student_id ON complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_needs_review ON complaints(needs_manual_review);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON complaints(created_at DESC);

