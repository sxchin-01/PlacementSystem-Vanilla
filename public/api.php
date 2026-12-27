<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/database.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
session_set_cookie_params(['httponly'=>true,'samesite'=>'Lax','secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','path'=>'/']);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
date_default_timezone_set('Asia/Kolkata');

class ApiError extends RuntimeException { public int $status; public function __construct(string $message,int $status=400){ parent::__construct($message); $this->status=$status; } }
function fail(string $message,int $status=400): never { throw new ApiError($message,$status); }
function reply(array $data,int $status=200): never { http_response_code($status); echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function required(array $input,string $field,int $max=255): string {
    $value=trim((string)($input[$field]??''));
    if($value===''||strlen($value)>$max) fail("Please provide a valid $field.");
    return $value;
}
function num(array $input,string $key,float $min,float $max): float {
    $v=$input[$key]??null;
    if(!is_numeric($v)||!is_finite((float)$v)||(float)$v<$min||(float)$v>$max) fail("Invalid $key.");
    return (float)$v;
}
function integer(array $input,string $key,int $min,int $max): int {
    $v=num($input,$key,$min,$max);
    if(floor($v)!==$v) fail("Invalid $key.");
    return (int)$v;
}
function choice(array $input,string $key,array $allowed): string {
    $value=required($input,$key); if(!in_array($value,$allowed,true)) fail("Invalid $key."); return $value;
}
function listInput(array $input,string $key,int $max=30): array {
    $value=$input[$key]??[]; if(!is_array($value)||count($value)>$max) fail("Invalid $key.");
    $out=[]; foreach($value as $item){ if(!is_string($item)||strlen(trim($item))>100) fail("Invalid $key."); if(trim($item)!=='')$out[]=trim($item); }
    return array_values(array_unique($out));
}
function emailInput(array $input): string {
    $email=strtolower(required($input,'email',120)); if(!filter_var($email,FILTER_VALIDATE_EMAIL)) fail('Invalid email address.'); return $email;
}
function dateInput(array $input,string $key): string {
    $v=required($input,$key,10); $date=DateTimeImmutable::createFromFormat('!Y-m-d',$v);
    if(!$date||$date->format('Y-m-d')!==$v) fail("Invalid $key."); return $v;
}
function optional(array $input,string $key,int $max=2000): string {
    $v=trim((string)($input[$key]??'')); if(strlen($v)>$max) fail("$key is too long."); return $v;
}
function resumeInput(array $input): string {
    $v=optional($input,'resumeUrl',1000);
    if($v!==''&&(!filter_var($v,FILTER_VALIDATE_URL)||!in_array(parse_url($v,PHP_URL_SCHEME),['http','https'],true))) fail('Resume must be an HTTP or HTTPS link.');
    return $v;
}
function batchInput(array $input,string $key): string {
    $v=required($input,$key,4); if(!preg_match('/^20\d{2}$/',$v)) fail("Invalid $key."); return $v;
}
function validateStudent(array $b): array {
    return ['rollNo'=>strtoupper(required($b,'rollNo',30)),'name'=>required($b,'name',100),'email'=>emailInput($b),'phone'=>optional($b,'phone',30),'department'=>choice($b,'department',DEPARTMENTS),'batch'=>batchInput($b,'batch'),'cgpa'=>num($b,'cgpa',0,10),'activeBacklogs'=>integer($b,'activeBacklogs',0,100),'skills'=>listInput($b,'skills'),'resumeUrl'=>resumeInput($b)];
}
function validateCompany(array $b): array {
    $depts=listInput($b,'eligibleDepts',6); if(array_diff($depts,DEPARTMENTS)) fail('Invalid department.');
    $stages=listInput($b,'stages',15); if(!$stages) $stages=DEFAULT_STAGES;
    if($stages[0]!=='Applied'||end($stages)!=='Hired'||in_array('Rejected',$stages,true)||in_array('Accepted',$stages,true)) fail('Stages must start with Applied and end with Hired. Rejected is built in.');
    $deadline=dateInput($b,'deadline'); $driveDate=dateInput($b,'driveDate'); if($driveDate<$deadline) fail('Drive date cannot precede application deadline.');
    return ['companyName'=>required($b,'companyName',120),'logo'=>optional($b,'logo',10),'industry'=>optional($b,'industry',100),'tier'=>choice($b,'tier',['Super Dream','Dream','Core','Mass Recruiter']),'roleTitle'=>required($b,'roleTitle',120),'roleType'=>choice($b,'roleType',['Full-Time','Internship','Intern + PPO']),'ctcLpa'=>num($b,'ctcLpa',0.01,10000),'stipendMonthly'=>num($b,'stipendMonthly',0,10000000),'location'=>required($b,'location',120),'minCgpa'=>num($b,'minCgpa',0,10),'maxBacklogs'=>integer($b,'maxBacklogs',0,100),'eligibleBatch'=>batchInput($b,'eligibleBatch'),'eligibleDepts'=>$depts,'requiredSkills'=>listInput($b,'requiredSkills'),'deadline'=>$deadline,'driveDate'=>$driveDate,'status'=>choice($b,'status',['Upcoming','Active','Completed']),'description'=>optional($b,'description',4000),'stages'=>$stages];
}
function requireRole(?array $user,string $role): void { if(!$user)fail('Please sign in.',401); if($user['role']!==$role)fail('Access denied.',403); }
function loginSession(array $u): void { session_regenerate_id(true); $_SESSION['user_id']=$u['id']; $_SESSION['csrf']=bin2hex(random_bytes(32)); }
function transaction(PDO $db,callable $work) { $db->beginTransaction(); try{$result=$work();$db->commit();return $result;}catch(Throwable $e){$db->rollBack();throw $e;} }
function bootstrap(PDO $db,?array $user): array {
    $companies=array_map(fn($c)=>companyRow($db,$c),rows($db,'SELECT * FROM companies ORDER BY drive_date,id'));
    $stats=one($db,"SELECT COUNT(*) AS totalStudents, COALESCE(SUM(CASE WHEN status='Placed' THEN 1 ELSE 0 END),0) AS placedStudents, COALESCE(MAX(highest_offer_lpa),0) AS highestCtc, COALESCE(ROUND(AVG(highest_offer_lpa),2),0) AS averageCtc FROM student_summary");
    $stats['placementRate']=$stats['totalStudents']?round(100*$stats['placedStudents']/$stats['totalStudents']):0;
    $stats['totalCompanies']=count($companies);
    $stats['totalApplications']=(int)one($db,'SELECT COUNT(*) as n FROM applications')['n'];
    $stats['branches']=rows($db,'SELECT * FROM branch_stats ORDER BY department');
    $stats['pipeline']=rows($db,'SELECT stage,COUNT(*) AS count FROM applications GROUP BY stage ORDER BY count DESC');
    $stats['tiers']=rows($db,'SELECT tier, COUNT(*) AS count FROM companies GROUP BY tier');
    $data=['csrf'=>$_SESSION['csrf'],'user'=>$user?userRow($user):null,'companies'=>$companies,'stats'=>$stats,'students'=>[],'applications'=>[],'users'=>[],'profile'=>null];
    $headline=one($db,'SELECT value FROM settings WHERE key=?',['headline']);
    $data['headline']=$headline?json_decode($headline['value'],true):null;
    if($user&&$user['role']==='admin'){
        $data['students']=array_map('studentRow',rows($db,'SELECT * FROM student_summary ORDER BY name'));
        $data['applications']=array_map(fn($a)=>applicationRow($db,$a),rows($db,'SELECT * FROM application_details ORDER BY applied_date DESC,id DESC'));
        $data['users']=array_map('userRow',rows($db,'SELECT * FROM users ORDER BY id'));
        $data['queryLog']=rows($db,'SELECT run_at,query,row_count,duration_ms FROM query_log ORDER BY id DESC LIMIT 20');
    } elseif($user){
        $profile=one($db,'SELECT * FROM student_summary WHERE id=?',[$user['student_id']]);
        $data['profile']=$profile?studentRow($profile):null;
        $data['applications']=array_map(fn($a)=>applicationRow($db,$a),rows($db,'SELECT * FROM application_details WHERE student_id=? ORDER BY applied_date DESC,id DESC',[$user['student_id']]));
    }
    return $data;
}
try {
    $db=database();
    $user=isset($_SESSION['user_id'])?one($db,'SELECT * FROM users WHERE id=? AND active=1',[$_SESSION['user_id']]):null;
    if(!$user)unset($_SESSION['user_id']);
    $action=$_GET['action']??'bootstrap';
    if($_SERVER['REQUEST_METHOD']==='GET'&&$action==='bootstrap') reply(bootstrap($db,$user));
    if($_SERVER['REQUEST_METHOD']!=='POST') fail('Method not allowed.',405);
    $body=json_decode(file_get_contents('php://input'),true);
    if(!is_array($body)) fail('Invalid request.');
    if(!hash_equals($_SESSION['csrf'],(string)($_SERVER['HTTP_X_CSRF_TOKEN']??''))) fail('Session changed. Refresh and try again.',403);
    switch($action){
        case 'login':
            $email=emailInput($body);$password=required($body,'password',200);
            $u=one($db,'SELECT * FROM users WHERE email=? AND active=1',[$email]);
            if(!$u||!password_verify($password,$u['password_hash'])) fail('Invalid email or password.',401);
            loginSession($u); reply(bootstrap($db,$u));
        case 'signup':
            $s=validateStudent($body);$password=required($body,'password',200);
            if(strlen($password)<8)fail('Use at least 8 characters for your password.');
            $uid=transaction($db,function()use($db,$s,$password){
                $sid=insert($db,'students',studentData($s));
                return insert($db,'users',['email'=>$s['email'],'name'=>$s['name'],'role'=>'student','student_id'=>$sid,'password_hash'=>password_hash($password,PASSWORD_DEFAULT)]);
            });
            $u=one($db,'SELECT * FROM users WHERE id=?',[$uid]);loginSession($u);reply(bootstrap($db,$u),201);
        case 'logout':
            $_SESSION=[];session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32));reply(bootstrap($db,null));
        case 'profile':
            requireRole($user,'student');
            // Academic identity and eligibility fields are maintained by the placement office.
            $name=required($body,'name',100);$skills=listInput($body,'skills');$phone=optional($body,'phone',30);$resume=resumeInput($body);
            transaction($db,function()use($db,$user,$name,$skills,$phone,$resume){
                update($db,'students',['name'=>$name,'phone'=>$phone,'skills'=>jsonList($skills),'resume_url'=>$resume],(int)$user['student_id']);
                update($db,'users',['name'=>$name],(int)$user['id']);
            });break;
        case 'apply':
            requireRole($user,'student');$driveId=integer($body,'driveId',1,PHP_INT_MAX);
            $c=one($db,'SELECT * FROM companies WHERE id=?',[$driveId]);if(!$c)fail('Drive not found.',404);
            $s=one($db,'SELECT * FROM students WHERE id=?',[$user['student_id']]);if(!$s)fail('Profile not found.',404);
            $depts=array_column(rows($db,'SELECT department FROM eligible_departments WHERE drive_id=?',[$driveId]),'department');$reasons=[];
            if($s['cgpa']<$c['min_cgpa'])$reasons[]='CGPA below the cutoff.';
            if($s['active_backlogs']>$c['max_backlogs'])$reasons[]='Too many active backlogs.';
            if($depts&&!in_array($s['department'],$depts,true))$reasons[]='Department not eligible.';
            if($s['batch']!==$c['eligible_batch'])$reasons[]='Batch not eligible.';
            if($c['deadline']<date('Y-m-d')||$c['status']==='Completed')$reasons[]='Registration closed.';
            if(one($db,'SELECT id FROM applications WHERE student_id=? AND drive_id=?',[$s['id'],$driveId]))$reasons[]='Already applied.';
            if($reasons)fail(implode(' ',$reasons));
            $resume=resumeInput($body)?:$s['resume_url'];
            transaction($db,function()use($db,$s,$driveId,$resume){
                $id=insert($db,'applications',['student_id'=>$s['id'],'drive_id'=>$driveId,'resume_url'=>$resume,'applied_date'=>date('Y-m-d')]);
                insert($db,'application_history',['application_id'=>$id,'stage'=>'Applied','date'=>date('Y-m-d'),'note'=>'Application submitted.']);
            });break;
        case 'withdraw':
            requireRole($user,'student');$id=integer($body,'id',1,PHP_INT_MAX);
            $a=one($db,'SELECT * FROM applications WHERE id=? AND student_id=?',[$id,$user['student_id']]);
            if(!$a)fail('Application not found.',404);if($a['stage']!=='Applied')fail('Only newly submitted applications can be withdrawn.');
            run($db,'DELETE FROM applications WHERE id=?',[$id]);break;
        case 'save_company':
            requireRole($user,'admin');$c=validateCompany($body);$id=(int)($body['id']??0);
            transaction($db,function()use($db,$c,$id){
                if($id){
                    if(!one($db,'SELECT id FROM companies WHERE id=?',[$id]))fail('Drive not found.',404);
                    $existing=array_column(rows($db,"SELECT DISTINCT stage FROM applications WHERE drive_id=? AND stage NOT IN ('Accepted','Rejected','Shortlisted')",[$id]),'stage');
                    if(array_diff($existing,$c['stages']))fail('A stage in use by an application cannot be removed.');
                    update($db,'companies',companyData($c),$id);
                }else{$id=insert($db,'companies',companyData($c));}
                setCompanyLists($db,$id,$c['eligibleDepts'],$c['stages']);
            });break;
        case 'delete_company':
            requireRole($user,'admin');$id=integer($body,'id',1,PHP_INT_MAX);run($db,'DELETE FROM companies WHERE id=?',[$id]);break;
        case 'save_student':
            requireRole($user,'admin');$s=validateStudent($body);$id=(int)($body['id']??0);
            if(!$id||!one($db,'SELECT id FROM students WHERE id=?',[$id]))fail('Student not found.',404);
            transaction($db,function()use($db,$s,$id){
                $data=studentData($s);unset($data['status']);
                update($db,'students',$data,$id);
                run($db,'UPDATE users SET email=?,name=? WHERE student_id=?',[$s['email'],$s['name'],$id]);
            });break;
        case 'set_stage':
            requireRole($user,'admin');$stage=required($body,'stage',100);$remarks=optional($body,'remarks',2000);
            $ids=$body['ids']??[$body['id']??0];if(!is_array($ids)||!$ids||count($ids)>100)fail('Select one or more applications.');
            transaction($db,function()use($db,$ids,$stage,$remarks){
                foreach(array_unique($ids) as $id){
                    $a=one($db,'SELECT * FROM applications WHERE id=?',[(int)$id]);if(!$a)fail('Application not found.',404);
                    $allowed=array_column(rows($db,'SELECT name FROM company_stages WHERE drive_id=?',[$a['drive_id']]),'name');
                    if(!in_array($stage,[...$allowed,'Accepted','Rejected'],true))fail('This stage is not configured for the selected drive.');
                    update($db,'applications',['stage'=>$stage,'remarks'=>$remarks],(int)$id);
                    insert($db,'application_history',['application_id'=>$id,'stage'=>$stage,'date'=>date('Y-m-d'),'note'=>$remarks?:'Status updated by placement office.']);
                }
            });break;
        case 'toggle_user':
            requireRole($user,'admin');$id=integer($body,'id',1,PHP_INT_MAX);
            if($id===(int)$user['id'])fail('You cannot disable your own account.');
            $target=one($db,'SELECT role,active FROM users WHERE id=?',[$id]);if(!$target)fail('User not found.',404);if($target['role']==='admin')fail('Administrator accounts cannot be disabled here.');
            update($db,'users',['active'=>$target['active']?0:1],$id);break;
        case 'headline':
            requireRole($user,'admin');$values=[];foreach(['highestPackage','averageCtc','placementRate','recruitingPartners'] as $key)$values[$key]=optional($body,$key,50);
            run($db,'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',['headline',json_encode($values)]);break;
        case 'query':
            requireRole($user,'admin');
            $query=trim(required($body,'query',5000));$query=rtrim($query,"; \t\n\r");
            if(!preg_match('/^(SELECT|WITH)\b/i',$query)||str_contains($query,';'))fail('Only one read-only SELECT query is supported.');
            // Copy only academic records into an isolated in-memory database. Never expose password hashes.
            $memory=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
            foreach(['students','companies','applications','application_history','eligible_departments','company_stages','student_summary','branch_stats','application_details'] as $table){
                $data=rows($db,"SELECT * FROM $table");
                $columns=rows($db,"PRAGMA table_info($table)");
                $numeric=['offers_count'=>'INTEGER','highest_offer_lpa'=>'REAL','total_students'=>'INTEGER','placed_count'=>'INTEGER','average_ctc_lpa'=>'REAL','highest_ctc_lpa'=>'REAL'];
                $definitions=array_map(function($column)use($numeric){
                    $type=strtoupper($column['type']??'');
                    if(!in_array($type,['INTEGER','REAL','TEXT','NUMERIC','BLOB'],true))$type=$numeric[$column['name']]??'TEXT';
                    return '"'.$column['name'].'" '.$type;
                },$columns);
                $memory->exec('CREATE TABLE '.$table.' ('.implode(',',$definitions).')');
                foreach($data as $row)insert($memory,$table,$row);
            }
            $memory->exec('PRAGMA query_only=ON');
            $start=microtime(true);
            try{$stmt=$memory->query('SELECT * FROM ('.$query.') LIMIT 200');$result=$stmt->fetchAll();$fields=[];for($i=0;$i<$stmt->columnCount();$i++)$fields[]=$stmt->getColumnMeta($i)['name'];}
            catch(PDOException $e){fail('SQL error: '.$e->getMessage());}
            $duration=round((microtime(true)-$start)*1000,3);
            insert($db,'query_log',['query'=>$query,'row_count'=>count($result),'duration_ms'=>$duration]);
            reply(['rows'=>$result,'fields'=>$fields,'rowCount'=>count($result),'executionTimeMs'=>$duration]);
        default: fail('Unknown action.',404);
    }
    $user=one($db,'SELECT * FROM users WHERE id=? AND active=1',[$user['id']]);
    reply(bootstrap($db,$user));
} catch(ApiError $e){reply(['error'=>$e->getMessage()],$e->status);}
catch(PDOException $e){error_log($e->getMessage());if(str_contains($e->getMessage(),'UNIQUE constraint'))reply(['error'=>'A record with those details already exists.'],409); if(str_contains($e->getMessage(),'Student is not eligible'))reply(['error'=>'Student is not eligible for this drive.'],400);reply(['error'=>'Database operation failed. Ensure PHP has the PDO SQLite extension.'],500);}
catch(Throwable $e){error_log($e->getMessage());reply(['error'=>'Unexpected server error. See the PHP server log.'],500);}
