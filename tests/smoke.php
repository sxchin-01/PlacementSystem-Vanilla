<?php
declare(strict_types=1);
// Run only on a local disposable PlaceHub instance.
$base=rtrim($argv[1]??'http://localhost:8000','/');
$host=parse_url($base,PHP_URL_HOST);
if(!in_array($host,['localhost','127.0.0.1','::1'],true)){fwrite(STDERR,"Use a local instance.\n");exit(1);}
class Client {
    public string $cookie='';
    public string $csrf='';
    public function __construct(public string $base) {}
    public function call(string $action='bootstrap',?array $body=null,int $expected=200): array {
        $headers=['Accept: application/json'];
        if($this->cookie)$headers[]='Cookie: '.$this->cookie;
        if($body!==null){$headers[]='Content-Type: application/json';$headers[]='X-CSRF-Token: '.$this->csrf;}
        $context=stream_context_create(['http'=>['method'=>$body===null?'GET':'POST','header'=>implode("\r\n",$headers),'ignore_errors'=>true,'content'=>$body===null?'':json_encode($body)]]);
        $raw=file_get_contents($this->base.'/api.php?action='.$action,false,$context);
        $responseHeaders=$http_response_header??[];
        $status=(int)explode(' ',$responseHeaders[0]??'HTTP/1.1 0')[1];
        foreach($responseHeaders as $header){if(preg_match('/^Set-Cookie:\s*([^;]+)/i',$header,$m))$this->cookie=$m[1];}
        $r=json_decode((string)$raw,true);
        if($status!==$expected||!is_array($r))throw new RuntimeException("$action returned $status, expected $expected: $raw");
        if(isset($r['csrf']))$this->csrf=$r['csrf'];
        return $r;
    }
}
function check(bool $ok,string $message): void {if(!$ok)throw new RuntimeException($message);echo "PASS: $message\n";}
$public=new Client($base);$initial=$public->call();
check($initial['user']===null&&count($initial['companies'])>=3,'Public drive directory and seeded data');
$public->call('query',['query'=>'SELECT * FROM students'],401);
echo "PASS: Anonymous SQL access blocked\n";
$admin=new Client($base);$admin->call();
$a=$admin->call('login',['email'=>'admin@placehub.edu','password'=>'PlaceHubDemo@123']);
check($a['user']['role']==='admin'&&count($a['students'])>=3,'Admin login and student records');
$student=new Client($base);$student->call();
$s=$student->call('login',['email'=>'student@placehub.edu','password'=>'PlaceHubDemo@123']);
check($s['user']['role']==='student'&&$s['students']===[]&&$s['profile']['id']===1,'Student-scoped profile and records');
$student->call('save_company',[],403);
echo "PASS: Student cannot create drives\n";
$t=time();
$drive=['companyName'=>'Smoke Test '.$t,'logo'=>'ST','industry'=>'Testing','tier'=>'Core','roleTitle'=>'Software Intern','roleType'=>'Internship','ctcLpa'=>6,'stipendMonthly'=>10000,'location'=>'Bengaluru','minCgpa'=>8.5,'maxBacklogs'=>0,'eligibleDepts'=>['CSE'],'eligibleBatch'=>'2027','requiredSkills'=>['SQL'],'deadline'=>date('Y-m-d',strtotime('+7 days')),'driveDate'=>date('Y-m-d',strtotime('+14 days')),'status'=>'Active','description'=>'Temporary test','stages'=>['Applied','Interview','Hired']];
$a=$admin->call('save_company',$drive);
$found=array_values(array_filter($a['companies'],fn($c)=>$c['companyName']===$drive['companyName']));
$id=$found[0]['id']??0;check($id>0,'Admin creates drive with custom stages');
try {
    $ineligible=new Client($base);$ineligible->call();$ineligible->call('login',['email'=>'rohan.kulkarni@placehub.edu','password'=>'PlaceHubDemo@123']);
    $ineligible->call('apply',['driveId'=>$id],400);echo "PASS: Ineligible application rejected\n";
    $s=$student->call('apply',['driveId'=>$id,'resumeUrl'=>'https://example.com/test.pdf']);
    $found=array_values(array_filter($s['applications'],fn($x)=>$x['driveId']===$id));
    $appId=$found[0]['id']??0;check($appId>0&&$found[0]['stage']==='Applied','Eligible student applies');
    $student->call('apply',['driveId'=>$id],400);echo "PASS: Duplicate application rejected\n";
    $admin->call('set_stage',['id'=>$appId,'stage'=>'Interview','remarks'=>'Smoke test']);
    $s=$student->call();$found=array_values(array_filter($s['applications'],fn($x)=>$x['driveId']===$id));
    check($found[0]['stage']==='Interview'&&count($found[0]['history'])>=2,'Stage update appears in student history');
    $admin->call('set_stage',['id'=>$appId,'stage'=>'Hired','remarks'=>'Test offer']);
    $s=$student->call();check($s['profile']['offersCount']>=2&&$s['profile']['status']==='Placed','Hire updates placement and offer summary');
    $q=$admin->call('query',['query'=>'SELECT COUNT(*) AS n FROM application_details']);
    check($q['rowCount']===1&&$q['rows'][0]['n']>=4,'SQL explorer executes a SELECT query');
    $admin->call('query',['query'=>'DELETE FROM students'],400);
    $admin->call('query',['query'=>'SELECT password_hash FROM users'],400);
    echo "PASS: SQL explorer blocks writes and excludes passwords\n";
} finally {$admin->call('delete_company',['id'=>$id]);}
$after=$admin->call();check(!in_array($id,array_column($after['companies'],'id'),true),'Drive deletion cleans up applications');
echo "All smoke tests passed.\n";
