PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY,
  roll_no TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL CHECK(department IN ('CSE','IT','ECE','EEE','MECH','CIVIL')),
  batch TEXT NOT NULL,
  cgpa REAL NOT NULL CHECK(cgpa BETWEEN 0 AND 10),
  active_backlogs INTEGER NOT NULL DEFAULT 0 CHECK(active_backlogs >= 0),
  skills TEXT NOT NULL DEFAULT '[]',
  resume_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Unplaced' CHECK(status IN ('Placed','In Process','Unplaced','Higher Studies'))
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','student')),
  student_id INTEGER UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_DATE,
  CHECK((role='admin' AND student_id IS NULL) OR (role='student' AND student_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY,
  company_name TEXT NOT NULL,
  logo TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL CHECK(tier IN ('Super Dream','Dream','Core','Mass Recruiter')),
  role_title TEXT NOT NULL,
  role_type TEXT NOT NULL CHECK(role_type IN ('Full-Time','Internship','Intern + PPO')),
  ctc_lpa REAL NOT NULL CHECK(ctc_lpa > 0),
  stipend_monthly REAL NOT NULL DEFAULT 0 CHECK(stipend_monthly >= 0),
  location TEXT NOT NULL,
  min_cgpa REAL NOT NULL CHECK(min_cgpa BETWEEN 0 AND 10),
  max_backlogs INTEGER NOT NULL DEFAULT 0 CHECK(max_backlogs >= 0),
  eligible_batch TEXT NOT NULL,
  required_skills TEXT NOT NULL DEFAULT '[]',
  deadline TEXT NOT NULL,
  drive_date TEXT NOT NULL CHECK(drive_date >= deadline),
  status TEXT NOT NULL CHECK(status IN ('Upcoming','Active','Completed')),
  description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS eligible_departments (
  drive_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  department TEXT NOT NULL CHECK(department IN ('CSE','IT','ECE','EEE','MECH','CIVIL')),
  PRIMARY KEY(drive_id,department)
);
CREATE TABLE IF NOT EXISTS company_stages (
  drive_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position >= 1),
  PRIMARY KEY(drive_id,name),
  UNIQUE(drive_id,position)
);
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  drive_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  applied_date TEXT NOT NULL DEFAULT CURRENT_DATE,
  stage TEXT NOT NULL DEFAULT 'Applied',
  remarks TEXT NOT NULL DEFAULT '',
  resume_url TEXT NOT NULL DEFAULT '',
  UNIQUE(student_id, drive_id)
);
CREATE TABLE IF NOT EXISTS application_history (
  id INTEGER PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT CURRENT_DATE,
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS query_log (id INTEGER PRIMARY KEY, run_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, query TEXT NOT NULL, row_count INTEGER NOT NULL, duration_ms REAL NOT NULL);

CREATE INDEX IF NOT EXISTS idx_students_dept_cgpa ON students(department,cgpa);
CREATE INDEX IF NOT EXISTS idx_app_drive_stage ON applications(drive_id,stage);
CREATE INDEX IF NOT EXISTS idx_app_student ON applications(student_id);
CREATE VIEW IF NOT EXISTS student_summary AS
  SELECT s.*, COUNT(CASE WHEN a.stage IN ('Hired','Accepted') THEN 1 END) AS offers_count,
    MAX(CASE WHEN a.stage IN ('Hired','Accepted') THEN c.ctc_lpa END) AS highest_offer_lpa
  FROM students s LEFT JOIN applications a ON a.student_id=s.id LEFT JOIN companies c ON c.id=a.drive_id GROUP BY s.id;
CREATE VIEW IF NOT EXISTS branch_stats AS
  SELECT department,COUNT(*) AS total_students,SUM(CASE WHEN status='Placed' THEN 1 ELSE 0 END) AS placed_count,
  ROUND(AVG(highest_offer_lpa),2) AS average_ctc_lpa,MAX(highest_offer_lpa) AS highest_ctc_lpa
  FROM student_summary GROUP BY department;
CREATE VIEW IF NOT EXISTS application_details AS
  SELECT a.*,s.name AS student_name,s.roll_no,s.department,s.cgpa,c.company_name,c.role_title,c.ctc_lpa
  FROM applications a JOIN students s ON s.id=a.student_id JOIN companies c ON c.id=a.drive_id;

CREATE TRIGGER IF NOT EXISTS eligible_application BEFORE INSERT ON applications
WHEN EXISTS (
  SELECT 1 FROM students s JOIN companies c ON c.id=NEW.drive_id WHERE s.id=NEW.student_id AND (
    s.cgpa<c.min_cgpa OR s.active_backlogs>c.max_backlogs OR s.batch<>c.eligible_batch
    OR (EXISTS(SELECT 1 FROM eligible_departments ed WHERE ed.drive_id=c.id)
      AND NOT EXISTS(SELECT 1 FROM eligible_departments ed WHERE ed.drive_id=c.id AND ed.department=s.department))
    OR c.deadline < NEW.applied_date OR c.status='Completed'
  )
)
BEGIN SELECT RAISE(ABORT,'Student is not eligible for this drive'); END;

CREATE TRIGGER IF NOT EXISTS application_added AFTER INSERT ON applications
BEGIN
 UPDATE students SET status=CASE WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=NEW.student_id AND stage IN ('Hired','Accepted')) THEN 'Placed'
   WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=NEW.student_id AND stage<>'Rejected') THEN 'In Process' ELSE 'Unplaced' END WHERE id=NEW.student_id AND status<>'Higher Studies';
END;
CREATE TRIGGER IF NOT EXISTS application_updated AFTER UPDATE OF stage ON applications
BEGIN
 UPDATE students SET status=CASE WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=NEW.student_id AND stage IN ('Hired','Accepted')) THEN 'Placed'
   WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=NEW.student_id AND stage<>'Rejected') THEN 'In Process' ELSE 'Unplaced' END WHERE id=NEW.student_id AND status<>'Higher Studies';
END;
CREATE TRIGGER IF NOT EXISTS application_removed AFTER DELETE ON applications
BEGIN
 UPDATE students SET status=CASE WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=OLD.student_id AND stage IN ('Hired','Accepted')) THEN 'Placed'
   WHEN EXISTS(SELECT 1 FROM applications WHERE student_id=OLD.student_id AND stage<>'Rejected') THEN 'In Process' ELSE 'Unplaced' END WHERE id=OLD.student_id AND status<>'Higher Studies';
END;
