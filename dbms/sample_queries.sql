-- PlaceHub / SQLite read-only academic query examples
-- 1. Eligible students for super dream drives
SELECT roll_no, name, department, cgpa, status
FROM students
WHERE cgpa >= 8.5 AND active_backlogs = 0
ORDER BY cgpa DESC;

-- 2. Branch-wise placement summary
SELECT * FROM branch_stats ORDER BY placed_count DESC;

-- 3. Application pipeline and average package
SELECT stage, COUNT(*) AS count, ROUND(AVG(ctc_lpa),2) AS avg_package_lpa
FROM application_details GROUP BY stage ORDER BY count DESC;

-- 4. Company applicants, including companies with no applications
SELECT c.company_name, COUNT(a.id) AS applicants
FROM companies c LEFT JOIN applications a ON a.drive_id=c.id
GROUP BY c.id ORDER BY applicants DESC;

-- 5. Students with accepted/hired offers
SELECT student_name, company_name, ctc_lpa, stage
FROM application_details WHERE stage IN ('Hired','Accepted') ORDER BY ctc_lpa DESC;
