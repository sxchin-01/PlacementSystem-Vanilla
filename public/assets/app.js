'use strict';

const $ = (s,root=document) => root.querySelector(s);
const $$ = (s,root=document) => [...root.querySelectorAll(s)];
const departments = ['CSE','IT','ECE','EEE','MECH','CIVIL'];
const tiers = ['Super Dream','Dream','Core','Mass Recruiter'];
const stages = ['Applied','Shortlisting','Online Assessment','Technical Interview','HR Interview','Hired','Accepted','Rejected'];
const demoPassword = 'PlaceHubDemo@123';
let data, toastTimer;
const app = $('#app'), dialog = $('#dialog');
const E = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2})+' LPA';
const shortDate = value => value ? new Date(value.slice(0,10)+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : '—';
const today = () => { const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value])); return parts.year+'-'+parts.month+'-'+parts.day; };
const nav = path => { location.hash = '#/'+path; };
const route = () => (location.hash.replace(/^#\/?/,'') || 'home').split('?')[0];
const logo = () => '<a class="logo" href="#/home"><img src="assets/logo.svg" alt=""><span>Place<strong>Hub</strong><small>Campus placement portal</small></span></a>';
const btn = (label,action,id='',style='') => `<button type="button" class="btn ${style}" data-action="${E(action)}" data-id="${E(id)}">${E(label)}</button>`;
const link = (label,path,style='') => `<a class="btn ${style}" href="#/${E(path)}">${E(label)}</a>`;
const badge = value => {
 const green=['Active','Placed','Accepted','Hired','Eligible','Super Dream','Enabled'], red=['Rejected','Not eligible','Closed','Disabled'], gold=['Upcoming','Dream','In Process','Shortlisting','Applied'];
 return `<span class="badge ${green.includes(value)?'green':red.includes(value)?'red':gold.includes(value)?'gold':value==='Technical Interview'||value==='Online Assessment'?'blue':''}">${E(value)}</span>`;
};
const symbol = (value,small=false) => `<span class="company-symbol ${small?'small':''}" aria-hidden="true">${E((value||'?').slice(0,2).toUpperCase())}</span>`;
const tags = a => `<div class="tags">${(a||[]).map(v=>`<span class="tag">${E(v)}</span>`).join('')||'<span class="muted">None specified</span>'}</div>`;
const empty = (title,desc='') => `<div class="empty"><h3>${E(title)}</h3><p>${E(desc)}</p></div>`;
const metric = (label,value,context='') => `<article class="metric"><div class="metric-label">${E(label)}</div><div class="metric-value">${E(value)}</div><div class="metric-context">${E(context)}</div></article>`;
const metrics = list => `<div class="metrics">${list.map(x=>metric(...x)).join('')}</div>`;
function toast(message,error=false) {
 const el=$('#toast'); el.textContent=message;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.className='';},5000);
}
async function request(action='bootstrap',body) {
 const res=await fetch('api.php?action='+encodeURIComponent(action),body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':data?.csrf||''},body:JSON.stringify(body)});
 let result;try{result=await res.json();}catch{throw new Error('Could not reach the PHP backend. Start the application with the PHP development server.');}
 if(!res.ok||result.error)throw new Error(result.error||'Request failed.');
 return result;
}
async function mutate(action,body,message='Changes saved.',close=true) {
 data=await request(action,body); if(close&&dialog.open)dialog.close();render();toast(message);
}
function publicNav() {
 const p=route(), navs=[['Home','home'],['Companies','companies'],['Open drives','drives'],['Pipeline','pipeline'],['Statistics','statistics'],['About','about']];
 return `<header class="topbar"><div class="nav-inner">${logo()}<nav class="nav-links" aria-label="Main menu">${navs.map(([label,path])=>`<a class="${p===path?'active':''}" href="#/${path}">${label}</a>`).join('')}</nav><div class="nav-actions">${data.user?link('Dashboard',data.user.role+'/dashboard'):link('Log in','login','btn-secondary')+link('Sign up','signup')}</div></div></header>`;
}
const footer = () => `<footer class="footer"><div class="container footer-inner">${logo()}<span>PlaceHub · Campus recruitment management system</span><a href="#/about">About the project</a></div></footer>`;
function publicPage(content) { return publicNav()+content+footer(); }
function statMetrics(publicHead=false) {
 const s=data.stats, h=publicHead?data.headline:null;
 return metrics([
 ['Highest package',h?.highestPackage||money(s.highestCtc),'Confirmed student offers'],
 ['Average package',h?.averageCtc||money(s.averageCtc),'Across placed students'],
 ['Placement rate',h?.placementRate||s.placementRate+'%',s.placedStudents+' of '+s.totalStudents+' students'],
 ['Recruiting drives',h?.recruitingPartners||s.totalCompanies,'Drive directory']
 ]);
}
function eligibility(c) {
 const s=data.profile; if(!s)return {label:'Sign in to check',ok:false,reasons:['Sign in with a student account to check your eligibility.']};
 const reasons=[];const a=data.applications.find(a=>a.driveId===c.id);
 if(a)return {label:'Already applied',ok:false,reasons:['Application stage: '+a.stage]};
 if(c.status==='Completed'||c.deadline<today())reasons.push('Registration has closed.');
 if(s.cgpa<c.minCgpa)reasons.push('Minimum CGPA: '+c.minCgpa+' (yours: '+s.cgpa+')');
 if(s.activeBacklogs>c.maxBacklogs)reasons.push('Maximum active backlogs: '+c.maxBacklogs);
 if(c.eligibleDepts.length&&!c.eligibleDepts.includes(s.department))reasons.push('Department not eligible.');
 if(s.batch!==c.eligibleBatch)reasons.push('Eligible batch: '+c.eligibleBatch);
 return {label:reasons.length?'Not eligible':'Eligible',ok:!reasons.length,reasons};
}
function driveCard(c,mode='public') {
 const e=eligibility(c), student=mode==='student', admin=mode==='admin';
 return `<article class="drive-card"><div class="drive-top">${symbol(c.logo||c.companyName)}${badge(c.tier)}</div><div><h3>${E(c.companyName)}</h3><p class="drive-title">${E(c.roleTitle)}</p></div><div class="buttons"><span class="ctc">${money(c.ctcLpa)}</span>${badge(c.status)}</div><div class="drive-meta"><div><small>Location</small><strong>${E(c.location)}</strong></div><div><small>Min. CGPA</small><strong>${E(c.minCgpa)}</strong></div><div><small>Deadline</small><strong>${shortDate(c.deadline)}</strong></div><div><small>Role type</small><strong>${E(c.roleType)}</strong></div></div>${student?`<div>${badge(e.label)} ${e.reasons.length?'<small class="muted">'+E(e.reasons[0])+'</small>':''}</div>`:''}<div class="drive-actions">${btn('View details','detail',c.id,'btn-secondary btn-small')}${admin?btn('Manage','edit-drive',c.id,'btn-small'):student&&e.ok?btn('Apply','apply',c.id,'btn-small'):!data.user?link('Log in to apply','login','btn-small'):''}</div></article>`;
}
function miniDrive(c) {return `<div class="list-row">${symbol(c.logo||c.companyName,true)}<div class="row-main"><strong>${E(c.companyName)}</strong><small>${E(c.roleTitle)}</small></div><strong>${money(c.ctcLpa)}</strong>${btn('View','detail',c.id,'btn-secondary btn-small')}</div>`;}
function landing() {
 const open=data.companies.filter(c=>c.status!=='Completed');
 return publicPage(`<main><section class="hero"><div class="container hero-layout"><div><div class="eyebrow">Campus recruitment · Batch 2027</div><h1>Your next chapter <span>starts here.</span></h1><p>Find recruitment opportunities, check academic eligibility, and follow your placement journey — all from one dedicated campus portal.</p><div class="buttons">${data.user?link('Open dashboard',data.user.role+'/dashboard'):link('Register as a student','signup')+link('Log in','login','btn-secondary')}${link('Explore drives','drives','btn-secondary')}</div></div><div class="portal-preview"><div class="preview-head"><div><p>Placement overview</p><h3>Current recruitment cycle</h3></div>${badge('Active')}</div><div class="preview-number">${data.stats.placementRate}%</div><p>${data.stats.placedStudents} of ${data.stats.totalStudents} students placed</p><div class="preview-bar"><span style="width:${data.stats.placementRate}%"></span></div>${open.slice(0,3).map(c=>`<div class="preview-row">${symbol(c.logo||c.companyName,true)}<div class="row-main"><strong>${E(c.companyName)}</strong><small>${E(c.roleTitle)}</small></div><strong>${money(c.ctcLpa)}</strong></div>`).join('')}</div></div></section><div class="container metrics-public">${statMetrics(true)}</div><section class="section container"><div class="section-head"><div><h2>Explore recruitment drives</h2><p>Find roles from our recruiting companies.</p></div>${link('All drives','drives','btn-secondary')}</div><div class="drive-grid">${open.slice(0,3).map(c=>driveCard(c)).join('')||empty('No active drives')}</div></section><section class="section container"><div class="section-head"><div><h2>Manage the placement journey</h2><p>From registration through the final offer.</p></div></div><div class="drive-grid">${[['01','Discover opportunities','Explore company details, package information, deadlines and role requirements.'],['02', 'Check eligibility','See whether your department, batch, CGPA and backlogs meet a company’s criteria.'],['03','Track your application','Follow each recruitment stage and the placement office’s updated remarks.']].map(([n,t,d])=>`<article class="panel"><div class="eyebrow">Step ${n}</div><h3>${t}</h3><p style="margin-top:8px">${d}</p></article>`).join('')}</div></section></main>`);
}
function driveFilters(mode) {
 return `<form class="toolbar" data-form="drive-filter"><input name="search" type="search" placeholder="Search company, role or location" aria-label="Search company, role or location"><select name="tier" aria-label="Filter by tier"><option value="">All tiers</option>${tiers.map(t=>`<option>${t}</option>`).join('')}</select><select name="status" aria-label="Filter by status"><option value="">All statuses</option><option>Active</option><option>Upcoming</option><option>Completed</option>${mode==='student'?'<option>Eligible</option>':''}</select><button class="btn btn-secondary">Filter</button></form><div class="drive-grid" id="drive-results" data-mode="${mode}">${data.companies.map(c=>driveCard(c,mode)).join('')||empty('No drives yet')}</div>`;
}
function publicDrives(companies=false) {
 return publicPage(`<main class="container page"><div class="section-head"><div><h1>${companies?'Recruiting companies':'Campus recruitment drives'}</h1><p>${companies?'Browse company profiles and their available roles.':'Explore upcoming and active job and internship opportunities.'}</p></div></div>${driveFilters('public')}</main>`);
}
function bars(list) {
 const max=Math.max(1,...list.map(x=>Number(x.value)||0));
 return `<div class="chart">${list.map(x=>`<div><div class="bar-label"><span>${E(x.label)}</span><strong>${E(x.display??x.value)}</strong></div><div class="bar"><span style="width:${Math.max(0,Math.min(100,100*Number(x.value)/max))}%"></span></div></div>`).join('')||empty('No data yet')}</div>`;
}
function analyticsPanels() {
 const s=data.stats;
 return `<div class="split"><section class="panel"><div class="panel-head"><div><h2>Branch-wise placements</h2><p>Placed students by department</p></div></div>${bars(s.branches.map(b=>({label:b.department,value:b.placed_count,display:b.placed_count+' / '+b.total_students})))}</section><section class="panel"><div class="panel-head"><div><h2>Application stages</h2><p>Current stage distribution</p></div></div>${bars(s.pipeline.map(x=>({label:x.stage,value:x.count})))}</section></div><div class="split"><section class="panel"><div class="panel-head"><h2>Recruiter tiers</h2></div>${bars(s.tiers.map(x=>({label:x.tier,value:x.count})))}</section><section class="panel"><div class="panel-head"><h2>Placement summary</h2></div><div class="table-wrap"><table><thead><tr><th>Department</th><th>Students</th><th>Placed</th><th>Avg. CTC</th></tr></thead><tbody>${s.branches.map(b=>`<tr><td>${E(b.department)}</td><td>${b.total_students}</td><td>${b.placed_count}</td><td>${b.average_ctc_lpa===null?'—':money(b.average_ctc_lpa)}</td></tr>`).join('')}</tbody></table></div></section></div>`;
}
function publicAnalytics() { return publicPage(`<main class="container page"><div class="section-head"><div><h1>Placement statistics</h1><p>Live aggregate recruitment and placement performance.</p></div></div>${statMetrics()}<div style="margin-top:20px">${analyticsPanels()}</div></main>`); }
function publicPipeline() {return publicPage(`<main class="container page"><div class="section-head"><div><h1>Recruitment pipeline</h1><p>Understand the stages and track the overall progress of applications.</p></div></div><div class="panel"><h2 style="margin-bottom:18px">Recruitment workflow</h2><div class="pipeline-board">${stages.slice(0,6).map((s,i)=>`<div class="pipeline-column"><h3>${i+1}. ${s}</h3><p>${['Submit your profile','Recruiter reviews applications','Complete the assessment','Demonstrate your technical skills','Discuss the role and fit','Receive the final offer'][i]}</p></div>`).join('')}</div></div><section class="panel"><div class="panel-head"><h2>Applications by stage</h2></div>${bars(data.stats.pipeline.map(x=>({label:x.stage,value:x.count})))}</section></main>`);}
function about() {return publicPage(`<main class="container page"><div class="section-head"><div><h1>About PlaceHub</h1><p>Campus recruitment and placement management system.</p></div></div><div class="split"><section class="panel"><h2>For students</h2><p style="margin-top:12px">Discover drives, automatically verify your academic eligibility, submit applications, and review placement progress.</p></section><section class="panel"><h2>For placement officers</h2><p style="margin-top:12px">Publish company drives, manage candidate records, update recruitment stages, and analyze placements using the SQL database explorer.</p></section></div><section class="panel"><h2>System design</h2><p style="margin:12px 0">PlaceHub uses HTML, CSS, vanilla JavaScript, and PHP. The local SQLite database stores users, student profiles, drives, recruitment stages and applications with relational integrity constraints.</p><div class="tags">${['HTML','CSS','JavaScript','PHP','SQLite (via PDO)'].map(s=>`<span class="tag">${s}</span>`).join('')}</div></section></main>`);}
function field(name,label,value='',type='text',attributes='') {return `<div class="field"><label for="f-${E(name)}">${E(label)}</label><input id="f-${E(name)}" name="${E(name)}" type="${E(type)}" value="${E(value)}" ${attributes}></div>`;}
function selectField(name,label,options,value='') {return `<div class="field"><label for="f-${E(name)}">${E(label)}</label><select name="${E(name)}" id="f-${E(name)}">${options.map(x=>`<option ${x===value?'selected':''}>${E(x)}</option>`).join('')}</select></div>`;}
function textareaField(name,label,value='',hint='') {return `<div class="field full"><label for="f-${E(name)}">${E(label)}</label><textarea id="f-${E(name)}" name="${E(name)}">${E(value)}</textarea>${hint?`<small>${E(hint)}</small>`:''}</div>`;}
function studentFields(s={},readOnly=false) {
 return field('name','Full name',s.name,'text','required')+field('email','Email address',s.email,'email',readOnly?'readonly':'required')+field('rollNo','Roll number',s.rollNo,'text',readOnly?'readonly':'required')+field('phone','Phone number',s.phone,'tel')+
 (readOnly?field('department','Department',s.department,'text','readonly'):selectField('department','Department',departments,s.department||'CSE'))+field('batch','Graduation year',s.batch||'2027','number',readOnly?'readonly':'required min="2000" max="2099"')+field('cgpa','CGPA',s.cgpa??'','number',readOnly?'readonly':'required min="0" max="10" step="0.01"')+field('activeBacklogs','Active backlogs',s.activeBacklogs??0,'number',readOnly?'readonly':'required min="0" max="100"')+textareaField('skills','Skills',s.skills?.join(', ')||'','Separate skills with commas.')+field('resumeUrl','Resume URL',s.resumeUrl,'url');
}
function auth(signup=false) {
 return publicPage(`<main class="auth-page"><section class="auth-card ${signup?'wide':''}"><h1>${signup?'Student registration':'Welcome back'}</h1><p>${signup?'Create your placement profile and discover opportunities.':'Sign in to access your placement dashboard.'}</p><form data-form="${signup?'signup':'login'}"><div class="fields">${signup?studentFields():field('email','Email address','','email','required autocomplete="username"')}${field('password','Password','','password',signup?'required minlength="8" autocomplete="new-password"':'required autocomplete="current-password"')}</div><p class="error-text" data-error></p><button type="submit" class="btn">${signup?'Create student account':'Sign in'}</button></form>${signup?`<p>Already registered? <a class="btn-plain" href="#/login">Log in</a></p>`:`<p>New to PlaceHub? <a class="btn-plain" href="#/signup">Register as a student</a></p><div class="demo-set"><h3>Demo accounts (local development)</h3><div class="demo-grid">${[['Admin · Tanisha','admin@placehub.edu'],['Student · Aarav','student@placehub.edu'],['Student · Diya','diya.patel@placehub.edu'],['Student · Rohan','rohan.kulkarni@placehub.edu']].map(([l,e])=>btn(l,'demo',e,'btn-secondary')).join('')}</div></div>`}</section></main>`);
}
const menus = {
 admin:[['Dashboard','dashboard','▦'],['Recruitment drives','companies','▣'],['Students','students','♙'],['Applications','applications','≡'],['Pipeline','pipeline','▥'],['Analytics','analytics','▤'],['DBMS explorer','dbms','⌘'],['User accounts','users','◎']],
 student:[['Dashboard','dashboard','▦'],['Explore drives','companies','▣'],['My applications','applications','≡'],['My analytics','analytics','▤'],['My profile','profile','◎']]
};
function shell(role,title,subtitle,content,actions='') {
 const current=route().split('/')[1], user=data.user;
 return `<div class="shell"><aside class="sidebar" id="sidebar">${logo()}<button class="btn btn-secondary btn-small mobile-menu" data-action="menu" type="button">Close menu</button><div class="nav-label">${role==='admin'?'Placement office':'Student portal'}</div><nav>${menus[role].map(([label,key,icon])=>`<a href="#/${role}/${key}" class="side-link ${current===key?'active':''}"><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</a>`).join('')}</nav><div class="side-bottom"><a class="side-link" href="#/home"><span class="nav-icon" aria-hidden="true">›</span>Public website</a><button type="button" class="btn btn-secondary" data-action="logout" style="width:100%">Sign out</button><div class="side-profile"><div class="avatar">${E(user.name[0])}</div><div><strong>${E(user.name)}</strong><small>${role==='admin'?'Placement officer':'Student'}</small></div></div></div></aside><main class="workspace"><header class="workspace-top"><div class="buttons">${btn('Menu','menu','','btn-secondary btn-small mobile-menu')}<span class="crumb">Portal / <strong>${E(title)}</strong></span></div>${badge(role==='admin'?'Placement office':'Student portal')}</header><div class="workspace-body"><div class="workspace-head"><div><h1>${E(title)}</h1><p>${E(subtitle)}</p></div><div class="buttons">${actions}</div></div>${content}</div></main></div>`;
}
function adminDashboard() {
 const s=data.stats;
 return shell('admin','Placement overview','Manage recruitment operations and student outcomes.',`${metrics([['Total students',s.totalStudents,'Registered profiles'],['Recruitment drives',s.totalCompanies,'Company opportunities'],['Applications',s.totalApplications,'All recruitment stages'],['Placement rate',s.placementRate+'%',s.placedStudents+' students placed']])}<div class="wide-split"><section class="panel"><div class="panel-head"><div><h2>Recruitment drives</h2><p>Current company opportunities</p></div>${link('View all','admin/companies','btn-secondary btn-small')}</div>${data.companies.slice(0,5).map(miniDrive).join('')||empty('No drives yet')}</section><section class="panel"><div class="panel-head"><div><h2>Application pipeline</h2><p>Stage distribution</p></div></div>${bars(s.pipeline.map(x=>({label:x.stage,value:x.count})))}</section></div><section class="panel"><div class="panel-head"><div><h2>Recent applications</h2><p>Latest recruitment activity</p></div>${link('All applications','admin/applications','btn-secondary btn-small')}</div>${applicationTable(data.applications.slice(0,6),false)}</section>`,btn('New drive','new-drive')+btn('Edit homepage stats','headline','','btn-secondary'));
}
function studentDashboard() {
 const s=data.profile; if(!s)return shell('student','Student dashboard','Profile unavailable.',empty('Profile not found','Contact the placement office.'));
 const eligible=data.companies.filter(c=>eligibility(c).ok), offers=data.applications.filter(a=>['Accepted','Hired'].includes(a.stage));
 return shell('student','Welcome, '+s.name.split(' ')[0],'Here is your placement journey at a glance.',`${metrics([['Your CGPA',s.cgpa,s.department+' · '+s.batch],['Eligible drives',eligible.length,'Matching your profile'],['Applications',data.applications.length,'Submitted applications'],['Offers',offers.length,s.status]])}<div class="wide-split"><section class="panel"><div class="panel-head"><div><h2>Recommended drives</h2><p>Opportunities matching your eligibility</p></div>${link('Explore all','student/companies','btn-secondary btn-small')}</div>${eligible.slice(0,5).map(miniDrive).join('')||empty('No matching drives','Browse the full directory to see other company requirements.')}</section><section class="panel"><div class="panel-head"><div><h2>Your profile</h2><p>${E(s.rollNo)}</p></div>${badge(s.status)}</div><div class="detail-grid"><div><small>Department</small><strong>${E(s.department)}</strong></div><div><small>Batch</small><strong>${E(s.batch)}</strong></div><div><small>CGPA</small><strong>${E(s.cgpa)}</strong></div><div><small>Backlogs</small><strong>${E(s.activeBacklogs)}</strong></div></div>${link('View profile','student/profile','btn-secondary')}</section></div><section class="panel"><div class="panel-head"><h2>Recent applications</h2>${link('Track applications','student/applications','btn-secondary btn-small')}</div>${applicationTable(data.applications.slice(0,4),false,false)}</section>`,link('Explore drives','student/companies'));
}
function dashboardDrives(role) {
 return shell(role,role==='admin'?'Recruitment drives':'Explore drives',role==='admin'?'Create, edit and manage campus recruitment opportunities.':'Check your eligibility and apply for open opportunities.',driveFilters(role),role==='admin'?btn('New drive','new-drive'):'');
}
function applicationTable(apps,editable=true,admin=true) {
 if(!apps.length)return empty('No applications','Applications will appear here as they are submitted.');
 return `<div class="table-wrap"><table><thead><tr>${editable?'<th><input type="checkbox" data-action="select-all" aria-label="Select all applications"></th>':''}${admin?'<th>Student</th>':''}<th>Company / Role</th><th>Applied</th><th>Package</th><th>Stage</th><th>Actions</th></tr></thead><tbody>${apps.map(a=>`<tr>${editable?`<td><input type="checkbox" name="applicationId" value="${a.id}" aria-label="Select ${E(a.studentName)}"></td>`:''}${admin?`<td><strong>${E(a.studentName)}</strong><small>${E(a.rollNo)} · ${E(a.department)}</small></td>`:''}<td><strong>${E(a.companyName)}</strong><small>${E(a.roleTitle)}</small></td><td>${shortDate(a.appliedDate)}</td><td>${money(a.ctcLpa)}</td><td>${badge(a.stage)}</td><td><div class="table-actions">${btn('View','application',a.id,'btn-secondary btn-small')}${editable?btn('Update','stage',a.id,'btn-small'):''}</div></td></tr>`).join('')}</tbody></table></div>`;
}
function adminApplications() {
 return shell('admin','Applications','Review student applications and advance recruitment stages.',`<section class="panel"><form class="toolbar" data-form="application-filter"><input name="search" type="search" placeholder="Search student or company" aria-label="Search applications"><select name="stage" aria-label="Stage"><option value="">All stages</option>${[...new Set([...stages,...data.applications.map(a=>a.stage)])].map(s=>`<option>${E(s)}</option>`).join('')}</select><button class="btn btn-secondary">Filter</button>${btn('Bulk update','bulk','','btn-secondary')}</form><div id="application-results">${applicationTable(data.applications)}</div></section>`);
}
function studentApplications() {
 return shell('student','My applications','Track the recruitment stage and placement office remarks.',`<div class="application-grid">${data.applications.map(a=>`<section class="panel app-card"><div class="list-row">${symbol(a.companyName,true)}<div class="row-main"><strong>${E(a.companyName)}</strong><small>${E(a.roleTitle)}</small></div>${badge(a.stage)}</div><div class="detail-grid"><div><small>Applied</small><strong>${shortDate(a.appliedDate)}</strong></div><div><small>CTC</small><strong>${money(a.ctcLpa)}</strong></div></div><div class="timeline">${a.history.map(h=>`<div class="timeline-item"><strong>${E(h.stage)}</strong><small>${shortDate(h.date)}</small><p>${E(h.note)}</p></div>`).join('')}</div><div class="buttons">${btn('View application','application',a.id,'btn-secondary btn-small')}${a.stage==='Applied'?btn('Withdraw','withdraw',a.id,'btn-danger btn-small'):''}</div></section>`).join('')||empty('No applications yet','Explore recruitment drives and apply to an eligible role.')}</div>`,link('Explore drives','student/companies'));
}
function studentsTable(students) {
 return students.length?`<div class="table-wrap"><table><thead><tr><th>Student</th><th>Department</th><th>Batch</th><th>CGPA</th><th>Backlogs</th><th>Status</th><th>Highest offer</th><th>Action</th></tr></thead><tbody>${students.map(s=>`<tr><td><strong>${E(s.name)}</strong><small>${E(s.rollNo)} · ${E(s.email)}</small></td><td>${E(s.department)}</td><td>${E(s.batch)}</td><td>${E(s.cgpa)}</td><td>${s.activeBacklogs}</td><td>${badge(s.status)}</td><td>${s.highestOfferLpa?money(s.highestOfferLpa):'—'}</td><td>${btn('Edit','edit-student',s.id,'btn-secondary btn-small')}</td></tr>`).join('')}</tbody></table></div>`:empty('No students match.');
}
function studentsPage() {return shell('admin','Student records','Review academic profiles, eligibility and placement outcomes.',`<section class="panel"><form class="toolbar" data-form="student-filter"><input name="search" type="search" placeholder="Search name, roll number or email" aria-label="Search students"><select name="department" aria-label="Department"><option value="">All departments</option>${departments.map(d=>`<option>${d}</option>`).join('')}</select><button class="btn btn-secondary">Filter</button></form><div id="student-results">${studentsTable(data.students)}</div></section>`);}
function adminPipeline() {
 const allStages=[...new Set([...stages,...data.applications.map(a=>a.stage)])];
 return shell('admin','Recruitment pipeline','Select an application to update its recruitment stage.',`<section class="panel"><form class="toolbar" data-form="pipeline-filter"><select name="driveId" aria-label="Filter by company"><option value="">All drives</option>${data.companies.map(c=>`<option value="${c.id}">${E(c.companyName)}</option>`).join('')}</select><button class="btn btn-secondary">Filter</button></form><div id="pipeline-results">${pipelineBoard(data.applications,allStages)}</div></section>`);
}
function pipelineBoard(apps,columns) {
 return `<div class="pipeline-board">${columns.map(stage=>`<div class="pipeline-column"><h3>${E(stage)} <span class="badge">${apps.filter(a=>a.stage===stage).length}</span></h3>${apps.filter(a=>a.stage===stage).map(a=>`<button class="pipeline-tile" data-action="stage" data-id="${a.id}"><strong>${E(a.studentName)}</strong><small>${E(a.companyName)}</small><span class="muted">${E(a.department)} · ${E(a.cgpa)}</span></button>`).join('')}</div>`).join('')}</div>`;
}
function usersPage() {
 return shell('admin','User accounts','Manage student access to the portal.',`<section class="panel"><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Registered</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.users.map(u=>`<tr><td><strong>${E(u.name)}</strong></td><td>${E(u.email)}</td><td>${E(u.role)}</td><td>${shortDate(u.createdAt)}</td><td>${badge(u.active?'Enabled':'Disabled')}</td><td>${u.role==='student'?btn(u.active?'Disable':'Enable','toggle-user',u.id,'btn-secondary btn-small'):'—'}</td></tr>`).join('')}</tbody></table></div></section>`);
}
function studentProfile() {return shell('student','My profile','Keep your contact details, skills and resume up to date.',`<section class="panel"><div class="notice">Your CGPA, backlogs, roll number, department and batch are maintained by the placement office.</div><form data-form="profile"><div class="fields">${studentFields(data.profile||{},true)}</div><p class="error-text" data-error></p><div class="form-actions"><button class="btn">Save profile</button></div></form></section>`);}
function adminAnalytics() {return shell('admin','Placement analytics','Live summaries from the placement database.',statMetrics()+analyticsPanels());}
function studentAnalytics() {
 const s=data.profile, apps=data.applications;
 const counts=[...new Set(apps.map(a=>a.stage))].map(stage=>({label:stage,value:apps.filter(a=>a.stage===stage).length}));
 return shell('student','My analytics','Understand your application activity and placement progress.',`${metrics([['Application count',apps.length,'All submitted applications'],['Offers',apps.filter(a=>['Hired','Accepted'].includes(a.stage)).length,'Hired / accepted'],['Eligible drives',data.companies.filter(c=>eligibility(c).ok).length,'Currently available'],['Highest offer',s.highestOfferLpa?money(s.highestOfferLpa):'—','Confirmed offer']])}<section class="panel"><div class="panel-head"><h2>Application stages</h2></div>${bars(counts)}</section>`);
}
const queries = [
 ['Eligible students','SELECT roll_no, name, department, cgpa, status FROM students WHERE cgpa >= 8.5 AND active_backlogs = 0 ORDER BY cgpa DESC;'],
 ['Branch placement summary','SELECT * FROM branch_stats ORDER BY placed_count DESC;'],
 ['Application pipeline','SELECT stage, COUNT(*) AS count, ROUND(AVG(ctc_lpa), 2) AS avg_package_lpa FROM application_details GROUP BY stage ORDER BY count DESC;'],
 ['Company applicants','SELECT c.company_name, COUNT(a.id) AS applicants FROM companies c LEFT JOIN applications a ON a.drive_id=c.id GROUP BY c.id ORDER BY applicants DESC;'],
 ['Placement offers','SELECT student_name, company_name, ctc_lpa, stage FROM application_details WHERE stage IN (\'Hired\', \'Accepted\') ORDER BY ctc_lpa DESC;']
];
function dbms() {
 return shell('admin','DBMS explorer','Run read-only SQL on live placement data.',`<section class="panel"><div class="notice">Queries run against a read-only snapshot of academic and recruitment tables. Passwords and user accounts are excluded. Up to 200 rows are returned.</div><div class="query-buttons">${queries.map(([title],i)=>btn(title,'query-preset',i,'btn-secondary btn-small')).join('')}</div><form data-form="query"><div class="field"><label for="sql-query">SQL statement</label><textarea class="codearea" id="sql-query" name="query" required>${E(queries[0][1])}</textarea></div><div class="buttons" style="margin-top:12px"><button class="btn" type="submit">Execute query</button>${btn('Clear','clear-query','','btn-secondary')}</div><p class="error-text" data-error></p></form><div id="query-result" style="margin-top:20px"></div></section><section class="panel"><div class="panel-head"><h2>Query history</h2></div><div id="query-log">${queryHistory(data.queryLog||[])}</div></section>`);
}
function queryHistory(log){return log.length?`<div class="table-wrap"><table><thead><tr><th>Time (UTC)</th><th>Query</th><th>Rows</th><th>Duration</th></tr></thead><tbody>${log.map(l=>`<tr><td>${E(l.run_at)}</td><td><code>${E(l.query)}</code></td><td>${l.row_count}</td><td>${l.duration_ms} ms</td></tr>`).join('')}</tbody></table></div>`:empty('No queries run yet');}
function render() {
 if(!data)return;
 const p=route(), [role,page]=p.split('/');
 document.title='PlaceHub — '+p.split('/').pop().replace(/^./,c=>c.toUpperCase());
 if(['admin','student'].includes(role)) {
  if(!data.user){nav('login');return;}
  if(data.user.role!==role){nav(data.user.role+'/dashboard');return;}
  const pages=role==='admin'?{dashboard:adminDashboard,companies:()=>dashboardDrives('admin'),students:studentsPage,applications:adminApplications,pipeline:adminPipeline,analytics:adminAnalytics,dbms,users:usersPage}:{dashboard:studentDashboard,companies:()=>dashboardDrives('student'),applications:studentApplications,analytics:studentAnalytics,profile:studentProfile};
  app.innerHTML=(pages[page]||pages.dashboard)();return;
 }
 const pages={home:landing,companies:()=>publicDrives(true),drives:()=>publicDrives(false),statistics:publicAnalytics,pipeline:publicPipeline,about,login:()=>auth(false),signup:()=>auth(true)};
 app.innerHTML=(pages[p]||landing)();
}
function modal(title,body) {
 $('#dialog-content').innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${E(title)}</h2><button type="button" data-action="close" class="close-btn" aria-label="Close dialog">×</button></div><div class="dialog-body">${body}</div>`;
 if(!dialog.open)dialog.showModal();
}
function formModal(title,form,body,label='Save',other='') {
 modal(title,`<form data-form="${form}"><div class="fields">${body}</div><p class="error-text" data-error></p><div class="form-actions">${other}${btn('Cancel','close','','btn-secondary')}<button type="submit" class="btn">${label}</button></div></form>`);
}
function driveDetail(c) {
 const e=eligibility(c), admin=data.user?.role==='admin';
 modal(c.companyName,`<div class="list-row">${symbol(c.logo||c.companyName)}<div class="row-main"><h2>${E(c.roleTitle)}</h2><p>${E(c.industry)} · ${E(c.roleType)}</p></div>${badge(c.tier)}</div><p style="margin-top:14px">${E(c.description)}</p><div class="detail-grid">${[['Package',money(c.ctcLpa)],['Monthly stipend',c.stipendMonthly?'₹'+c.stipendMonthly.toLocaleString('en-IN'):'—'],['Location',c.location],['CGPA cutoff',c.minCgpa],['Max backlogs',c.maxBacklogs],['Eligible batch',c.eligibleBatch],['Deadline',shortDate(c.deadline)],['Drive date',shortDate(c.driveDate)]].map(([k,v])=>`<div><small>${E(k)}</small><strong>${E(v)}</strong></div>`).join('')}</div><h3>Eligible departments</h3><div style="margin:8px 0 16px">${tags(c.eligibleDepts)}</div><h3>Required skills</h3><div style="margin:8px 0 16px">${tags(c.requiredSkills)}</div><h3>Recruitment stages</h3><div style="margin:8px 0 16px">${tags(c.stages)}</div>${data.profile?`<div class="notice ${e.ok?'':'gold'}">${E(e.label)}${e.reasons.length?' · '+E(e.reasons.join(' ')):''}</div>`:''}<div class="buttons">${admin?btn('Edit drive','edit-drive',c.id)+btn('View applicants','applicants',c.id,'btn-secondary'):data.profile&&e.ok?btn('Apply for this role','apply',c.id):!data.user?link('Log in to apply','login'):''}${btn('Close','close','','btn-secondary')}</div>`);
}
function driveForm(c={}) {
 const val=(k,d='')=>c[k]??d;
 formModal(c.id?'Edit recruitment drive':'Create recruitment drive','save_company',`<input type="hidden" name="id" value="${c.id||''}">`+
 field('companyName','Company name',val('companyName'),'text','required')+field('logo','Company initials',val('logo'),'text','maxlength="10"')+field('industry','Industry',val('industry'))+selectField('tier','Tier',tiers,val('tier','Core'))+field('roleTitle','Role title',val('roleTitle'),'text','required')+selectField('roleType','Role type',['Full-Time','Internship','Intern + PPO'],val('roleType','Full-Time'))+field('ctcLpa','Package (LPA)',val('ctcLpa'),'number','required min="0.01" step="0.01"')+field('stipendMonthly','Monthly stipend (₹)',val('stipendMonthly',0),'number','required min="0" step="1"')+field('location','Location',val('location'),'text','required')+field('minCgpa','Minimum CGPA',val('minCgpa',7),'number','required min="0" max="10" step="0.01"')+field('maxBacklogs','Maximum active backlogs',val('maxBacklogs',0),'number','required min="0" step="1"')+field('eligibleBatch','Eligible graduation year',val('eligibleBatch','2027'),'number','required min="2000" max="2099"')+field('deadline','Application deadline',val('deadline'),'date','required')+field('driveDate','Drive date',val('driveDate'),'date','required')+selectField('status','Drive status',['Upcoming','Active','Completed'],val('status','Upcoming'))+
 `<div class="field full"><label>Eligible departments</label><div class="tags">${departments.map(d=>`<label class="tag" style="display:flex;align-items:center;gap:5px"><input type="checkbox" name="eligibleDepts" value="${d}" ${(c.eligibleDepts||departments).includes(d)?'checked':''}>${d}</label>`).join('')}</div><small>No selected departments means all branches are eligible.</small></div>`+
 textareaField('requiredSkills','Required skills',val('requiredSkills',[]).join(', '),'Separate skills with commas.')+textareaField('description','Description',val('description'))+textareaField('stages','Recruitment stages',val('stages',stages.slice(0,6)).join(', '),'Comma-separated. Start with Applied; end with Hired. Rejected is built in.'),'Save drive',c.id?btn('Delete drive','delete-drive',c.id,'btn-danger'):'');
}
function appDetail(a) {
 modal('Application details',`<div class="list-row">${symbol(a.companyName)}<div class="row-main"><h2>${E(a.companyName)}</h2><p>${E(a.roleTitle)}</p></div>${badge(a.stage)}</div><div class="detail-grid"><div><small>Student</small><strong>${E(a.studentName)}</strong></div><div><small>Application date</small><strong>${shortDate(a.appliedDate)}</strong></div><div><small>Package</small><strong>${money(a.ctcLpa)}</strong></div><div><small>Department / CGPA</small><strong>${E(a.department)} / ${E(a.cgpa)}</strong></div></div>${a.resumeUrl&&/^https?:\/\//i.test(a.resumeUrl)?`<div class="buttons"><a href="${E(a.resumeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-small">View resume</a></div>`:''}<h3 style="margin-top:15px">Stage history</h3><div class="timeline">${a.history.map(h=>`<div class="timeline-item"><strong>${E(h.stage)}</strong><small>${shortDate(h.date)}</small><p>${E(h.note)}</p></div>`).join('')}</div><p>${E(a.remarks)}</p><div class="buttons" style="margin-top:16px">${data.user?.role==='admin'?btn('Update stage','stage',a.id):a.stage==='Applied'?btn('Withdraw','withdraw',a.id,'btn-danger'):''}${btn('Close','close','','btn-secondary')}</div>`);
}
function stageForm(ids) {
 const selected=data.applications.filter(a=>ids.includes(a.id));
 if(!selected.length){toast('Select one or more applications.',true);return;}
 let common;
 for(const a of selected){const c=data.companies.find(c=>c.id===a.driveId);const allowed=[...(c?.stages||stages.slice(0,6)),'Accepted','Rejected'];common=common?common.filter(s=>allowed.includes(s)):allowed;}
 formModal(selected.length===1?'Update application stage':'Update '+selected.length+' applications','set_stage',`<input type="hidden" name="ids" value="${E(ids.join(','))}">`+selectField('stage','Recruitment stage',common,selected[0].stage)+textareaField('remarks','Placement officer remarks',selected.length===1?selected[0].remarks:''),'Update stage');
}
function readForm(form) {const fd=new FormData(form),obj=Object.fromEntries(fd.entries()); if('skills'in obj)obj.skills=obj.skills.split(',').map(x=>x.trim()).filter(Boolean); if('requiredSkills'in obj)obj.requiredSkills=obj.requiredSkills.split(',').map(x=>x.trim()).filter(Boolean); if('stages'in obj)obj.stages=obj.stages.split(',').map(x=>x.trim()).filter(Boolean); if(form.dataset.form==='save_company')obj.eligibleDepts=fd.getAll('eligibleDepts'); if('ids'in obj)obj.ids=obj.ids.split(',').map(Number);return obj;}
async function login(email,password){data=await request('login',{email,password});if(dialog.open)dialog.close();nav(data.user.role+'/dashboard');render();toast('Signed in successfully.');}
document.addEventListener('click',async event=>{
 const el=event.target.closest('[data-action]');
 if(event.target.closest('a[href^="#/"]')&&dialog.open)dialog.close();
 if(!el)return;
 const action=el.dataset.action,id=el.dataset.id, numeric=Number(id);
 const company=()=>data.companies.find(c=>c.id===numeric), application=()=>data.applications.find(a=>a.id===numeric);
 try {
  switch(action){
   case 'close':dialog.close();break;
   case 'menu':$('#sidebar')?.classList.toggle('open');break;
   case 'demo':await login(id,demoPassword);break;
   case 'logout':data=await request('logout',{});nav('home');render();toast('Signed out.');break;
   case 'detail':if(company())driveDetail(company());break;
   case 'new-drive':driveForm();break;
   case 'edit-drive':if(company())driveForm(company());break;
   case 'delete-drive':if(company()&&confirm('Delete '+company().companyName+' and all of its applications?'))await mutate('delete_company',{id:numeric},'Drive deleted.');break;
   case 'applicants':if(company())modal(company().companyName+' applicants',applicationTable(data.applications.filter(a=>a.driveId===numeric),false));break;
   case 'apply':if(company()){const e=eligibility(company());if(!e.ok){toast(e.reasons.join(' '),true);break;}formModal('Apply to '+company().companyName,'apply',`<input type="hidden" name="driveId" value="${numeric}">`+field('resumeUrl','Resume link',data.profile?.resumeUrl||'','url')+`<div class="field full"><p>Submit your profile for ${E(company().roleTitle)}. The placement office will review your application.</p></div>`,'Submit application');}break;
   case 'application':if(application())appDetail(application());break;
   case 'withdraw':if(confirm('Withdraw this application?'))await mutate('withdraw',{id:numeric},'Application withdrawn.');break;
   case 'stage':stageForm([numeric]);break;
   case 'bulk':stageForm($$('input[name=applicationId]:checked').map(x=>Number(x.value)));break;
   case 'select-all':$$('input[name=applicationId]').forEach(x=>{x.checked=el.checked;});break;
   case 'edit-student':{const s=data.students.find(s=>s.id===numeric);if(s)formModal('Edit student record','save_student',`<input type="hidden" name="id" value="${s.id}">`+studentFields(s),'Save student');break;}
   case 'toggle-user':{const u=data.users.find(u=>u.id===numeric);if(u&&confirm((u.active?'Disable ':'Enable ')+u.name+'?'))await mutate('toggle_user',{id:numeric},'Account updated.');break;}
   case 'headline':{const h=data.headline||{};formModal('Homepage headline statistics','headline',field('highestPackage','Highest package',h.highestPackage||'')+field('averageCtc','Average CTC',h.averageCtc||'')+field('placementRate','Placement rate',h.placementRate||'')+field('recruitingPartners','Recruiting partners',h.recruitingPartners||'')+'<div class="field full"><small>Leave blank to use the live database statistic.</small></div>','Save statistics');break;}
   case 'query-preset':$('#sql-query').value=queries[numeric][1];break;
   case 'clear-query':$('#sql-query').value='';$('#query-result').innerHTML='';break;
  }
 }catch(error){toast(error.message,true);}
});
document.addEventListener('submit',async event=>{
 const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();
 const kind=form.dataset.form,b=readForm(form);
 const errorEl=$('[data-error]',form);if(errorEl)errorEl.textContent='';
 const submit=$('button[type=submit]',form)||$('button:not([type])',form);
 try {
  if(kind==='drive-filter'){
   const el=$('#drive-results'), search=b.search.toLowerCase(),mode=el.dataset.mode;
   const filtered=data.companies.filter(c=>(c.companyName+' '+c.roleTitle+' '+c.location+' '+c.industry).toLowerCase().includes(search)&&(!b.tier||c.tier===b.tier)&&(!b.status||(b.status==='Eligible'?eligibility(c).ok:c.status===b.status)));
   el.innerHTML=filtered.map(c=>driveCard(c,mode)).join('')||empty('No matching drives','Try a different search or filter.');return;
  }
  if(kind==='student-filter'){const s=b.search.toLowerCase();$('#student-results').innerHTML=studentsTable(data.students.filter(x=>(x.name+' '+x.rollNo+' '+x.email).toLowerCase().includes(s)&&(!b.department||x.department===b.department)));return;}
  if(kind==='application-filter'){const s=b.search.toLowerCase();$('#application-results').innerHTML=applicationTable(data.applications.filter(x=>(x.studentName+' '+x.companyName+' '+x.rollNo).toLowerCase().includes(s)&&(!b.stage||x.stage===b.stage)));return;}
  if(kind==='pipeline-filter'){const c=data.companies.find(x=>x.id===Number(b.driveId));const filtered=c?data.applications.filter(a=>a.driveId===c.id):data.applications;$('#pipeline-results').innerHTML=pipelineBoard(filtered,[...new Set([...(c?[...c.stages,'Accepted','Rejected']:stages),...filtered.map(a=>a.stage)])]);return;}
  if(submit)submit.disabled=true;
  if(kind==='login'){await login(b.email,b.password);return;}
  if(kind==='signup'){data=await request('signup',b);nav('student/dashboard');render();toast('Student account created.');return;}
  if(kind==='query'){
   const r=await request('query',b);
   $('#query-result').innerHTML=`<div class="notice">${r.rowCount} row(s) · ${r.executionTimeMs} ms</div>${r.rows.length?`<div class="table-wrap"><table><thead><tr>${r.fields.map(f=>`<th>${E(f)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(row=>`<tr>${r.fields.map(f=>`<td>${E(row[f]??'NULL')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty('Query completed','No matching rows.')}`;
   const fresh=await request();data.queryLog=fresh.queryLog;$('#query-log').innerHTML=queryHistory(data.queryLog);return;
  }
  const messages={apply:'Application submitted.',profile:'Profile saved.',save_company:'Drive saved.',save_student:'Student record updated.',set_stage:'Application stage updated.',headline:'Homepage statistics saved.'};
  if(messages[kind])await mutate(kind,b,messages[kind]);
 }catch(error){if(errorEl)errorEl.textContent=error.message;else toast(error.message,true);}
 finally{if(submit)submit.disabled=false;}
});
window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();render();window.scrollTo(0,0);});
(async function init(){try{data=await request();render();}catch(e){app.innerHTML=`<main class="loading"><h1>PlaceHub could not connect</h1><p>${E(e.message)}</p><p>Run <code>php -S localhost:8000 -t public</code> from the project folder, then open <a class="btn-plain" href="http://localhost:8000">localhost:8000</a>.</p><button class="btn" onclick="location.reload()">Retry</button></main>`;}})();
