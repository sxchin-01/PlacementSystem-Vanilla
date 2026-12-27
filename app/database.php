<?php
declare(strict_types=1);

const DEPARTMENTS = ['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL'];
const DEFAULT_STAGES = ['Applied','Shortlisting','Online Assessment','Technical Interview','HR Interview','Hired'];
const DEMO_PASSWORD = 'PlaceHubDemo@123';

function database(): PDO {
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) mkdir($dir, 0700, true);
    $db = new PDO('sqlite:' . $dir . '/placehub.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    $db->exec(file_get_contents(dirname(__DIR__) . '/dbms/schema.sql'));
    if (!one($db, 'SELECT value FROM settings WHERE key=?', ['seeded'])) {
        $db->beginTransaction();
        try {
            if (!one($db, 'SELECT value FROM settings WHERE key=?', ['seeded'])) seed($db);
            $db->commit();
        } catch (Throwable $e) { $db->rollBack(); throw $e; }
    }
    return $db;
}
function run(PDO $db, string $sql, array $params = []): PDOStatement {
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}
function rows(PDO $db, string $sql, array $params=[]): array { return run($db,$sql,$params)->fetchAll(); }
function one(PDO $db, string $sql, array $params=[]): ?array { return run($db,$sql,$params)->fetch() ?: null; }
function insert(PDO $db, string $table, array $data): int {
    $cols = array_keys($data);
    run($db, 'INSERT INTO '.$table.' ('.implode(',',$cols).') VALUES ('.implode(',',array_fill(0,count($cols),'?')).')', array_values($data));
    return (int)$db->lastInsertId();
}
function update(PDO $db,string $table,array $data,int $id): void {
    $fields = implode(',',array_map(fn($k)=>"$k=?",array_keys($data)));
    run($db,"UPDATE $table SET $fields WHERE id=?", [...array_values($data),$id]);
}
function jsonList($value): string { return json_encode(array_values((array)$value), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR); }
function decodeList($value): array { return json_decode((string)$value,true) ?: []; }
function studentRow(array $s): array {
    return ['id'=>$s['id'],'rollNo'=>$s['roll_no'],'name'=>$s['name'],'email'=>$s['email'],'phone'=>$s['phone'],'department'=>$s['department'],'batch'=>$s['batch'],'cgpa'=>(float)$s['cgpa'],'activeBacklogs'=>(int)$s['active_backlogs'],'skills'=>decodeList($s['skills']),'resumeUrl'=>$s['resume_url'],'status'=>$s['status'],'offersCount'=>(int)($s['offers_count']??0),'highestOfferLpa'=>$s['highest_offer_lpa']??null];
}
function companyRow(PDO $db,array $c): array {
    return ['id'=>$c['id'],'companyName'=>$c['company_name'],'logo'=>$c['logo'],'industry'=>$c['industry'],'tier'=>$c['tier'],'roleTitle'=>$c['role_title'],'roleType'=>$c['role_type'],'ctcLpa'=>(float)$c['ctc_lpa'],'stipendMonthly'=>(float)$c['stipend_monthly'],'location'=>$c['location'],'minCgpa'=>(float)$c['min_cgpa'],'maxBacklogs'=>(int)$c['max_backlogs'],'eligibleDepts'=>array_column(rows($db,'SELECT department FROM eligible_departments WHERE drive_id=? ORDER BY department',[$c['id']]),'department'),'eligibleBatch'=>$c['eligible_batch'],'requiredSkills'=>decodeList($c['required_skills']),'deadline'=>$c['deadline'],'driveDate'=>$c['drive_date'],'status'=>$c['status'],'description'=>$c['description'],'applicantsCount'=>(int)one($db,'SELECT COUNT(*) AS n FROM applications WHERE drive_id=?',[$c['id']])['n'],'stages'=>array_column(rows($db,'SELECT name FROM company_stages WHERE drive_id=? ORDER BY position',[$c['id']]),'name')];
}
function applicationRow(PDO $db,array $a): array {
    return ['id'=>$a['id'],'studentId'=>$a['student_id'],'driveId'=>$a['drive_id'],'studentName'=>$a['student_name'],'rollNo'=>$a['roll_no'],'department'=>$a['department'],'cgpa'=>(float)$a['cgpa'],'companyName'=>$a['company_name'],'roleTitle'=>$a['role_title'],'ctcLpa'=>(float)$a['ctc_lpa'],'appliedDate'=>$a['applied_date'],'stage'=>$a['stage'],'remarks'=>$a['remarks'],'resumeUrl'=>$a['resume_url'],'history'=>rows($db,'SELECT stage,date,note FROM application_history WHERE application_id=? ORDER BY id',[$a['id']])];
}
function userRow(array $u): array { return ['id'=>$u['id'],'name'=>$u['name'],'email'=>$u['email'],'role'=>$u['role'],'studentId'=>$u['student_id'],'active'=>(bool)$u['active'],'createdAt'=>$u['created_at']]; }
function companyData(array $c): array {
    return ['company_name'=>$c['companyName'],'logo'=>$c['logo']??'','industry'=>$c['industry']??'','tier'=>$c['tier'],'role_title'=>$c['roleTitle'],'role_type'=>$c['roleType'],'ctc_lpa'=>$c['ctcLpa'],'stipend_monthly'=>$c['stipendMonthly']??0,'location'=>$c['location'],'min_cgpa'=>$c['minCgpa'],'max_backlogs'=>$c['maxBacklogs'],'eligible_batch'=>$c['eligibleBatch'],'required_skills'=>jsonList($c['requiredSkills']??[]),'deadline'=>$c['deadline'],'drive_date'=>$c['driveDate'],'status'=>$c['status'],'description'=>$c['description']??''];
}
function studentData(array $s): array {
    return ['roll_no'=>$s['rollNo'],'name'=>$s['name'],'email'=>$s['email'],'phone'=>$s['phone']??'','department'=>$s['department'],'batch'=>$s['batch'],'cgpa'=>$s['cgpa'],'active_backlogs'=>$s['activeBacklogs']??0,'skills'=>jsonList($s['skills']??[]),'resume_url'=>$s['resumeUrl']??'','status'=>$s['status']??'Unplaced'];
}
function setCompanyLists(PDO $db,int $id,array $departments,array $stages): void {
    run($db,'DELETE FROM eligible_departments WHERE drive_id=?',[$id]);
    foreach(array_unique($departments) as $dept) insert($db,'eligible_departments',['drive_id'=>$id,'department'=>$dept]);
    run($db,'DELETE FROM company_stages WHERE drive_id=?',[$id]);
    foreach(array_values($stages) as $i=>$stage) insert($db,'company_stages',['drive_id'=>$id,'name'=>$stage,'position'=>$i+1]);
}
function seed(PDO $db): void {
    $seed = json_decode(file_get_contents(dirname(__DIR__).'/data/seed.json'),true,512,JSON_THROW_ON_ERROR);
    foreach($seed['students'] as $s) insert($db,'students',['id'=>$s['id'],...studentData($s)]);
    foreach($seed['users'] as $u) insert($db,'users',['id'=>$u['id'],'email'=>$u['email'],'name'=>$u['name'],'role'=>$u['role'],'student_id'=>$u['studentId']??null,'active'=>1,'password_hash'=>password_hash(DEMO_PASSWORD,PASSWORD_DEFAULT),'created_at'=>$u['createdAt']]);
    foreach($seed['companies'] as $i=>$c) {
        // Keep the original demo drives usable on any installation date.
        $c['deadline']=date('Y-m-d',strtotime('+'.(14+$i*7).' days'));
        $c['driveDate']=date('Y-m-d',strtotime('+'.(21+$i*7).' days'));
        insert($db,'companies',['id'=>$c['id'],...companyData($c)]);
        setCompanyLists($db,$c['id'],$c['eligibleDepts'],array_column($c['stages'],'name'));
    }
    // The historical Amazon application predates the current threshold.
    // Seed history separately with a temporary threshold; restore the actual cutoff.
    $db->exec('UPDATE companies SET min_cgpa=7.9 WHERE id=3');
    foreach($seed['applications'] as $a) {
        insert($db,'applications',['id'=>$a['id'],'student_id'=>$a['studentId'],'drive_id'=>$a['driveId'],'applied_date'=>$a['appliedDate'],'stage'=>$a['stage'],'remarks'=>$a['remarks']??'','resume_url'=>$a['resumeUrl']??'']);
        foreach($a['history'] as $h) insert($db,'application_history',['application_id'=>$a['id'],...$h]);
    }
    $db->exec('UPDATE companies SET min_cgpa=8.0 WHERE id=3');
    insert($db,'settings',['key'=>'seeded','value'=>'1']);
}
