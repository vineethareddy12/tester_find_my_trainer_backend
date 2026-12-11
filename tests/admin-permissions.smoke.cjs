// Run only against the disposable trainer-flow database.
const assert=require('node:assert/strict');
if(process.env.FMT_ISOLATED_TRAINER_FLOW!=='1'||!process.env.DATABASE_URL.endsWith('/fmt_trainer_flow_test')) throw Error('Use the isolated trainer flow DB');
const req=require('supertest')(require('../src/app').createApp());
const {prisma}=require('../src/config/database');
const bcrypt=require('bcrypt');
const checks=[
 ['Dashboard','admin.dashboard.view','/admin/dashboard-overview'],
 ['Trainer Management','admin.trainers.view','/admin/trainers'],
 ['Interviews','admin.trainers.view','/admin/interviews'],
 ['Training Management','admin.training.manage','/admin/training-config','/admin/offerings'],
 ['Bookings Management','admin.bookings.view','/admin/bookings'],
 ['Public Inquiries','admin.inquiries.view','/admin/inquiries'],
 ['Payments','admin.corporate.manage','/admin/payments'],
 ['Applicants','admin.applicants.manage','/admin/applicants'],
 ['Reviews Moderation','admin.reviews.moderate','/admin/reviews'],
 ['Reports','admin.reports.view','/admin/reports/summary'],
 ['Skills','admin.skills.manage','/admin/skills','/admin/skills/categories'],
 ['Notifications',null,'/notifications'],
 ['Notification Administration','admin.settings.manage','/admin/notifications/templates','/admin/notifications/email-logs'],
 ['Settings & RBAC','admin.settings.manage','/admin/users','/admin/roles','/admin/settings','/admin/audit-logs']
];
const auth=async(email,password)=>{const r=await req.post('/api/v1/auth/login').send({email,password});if(r.status!==200)throw Error('login '+r.status);return r.body.data.accessToken};
(async()=>{
 const admin=await auth(process.env.ADMIN_SEED_EMAIL,process.env.ADMIN_SEED_PASSWORD);
 const role=await prisma.role.findUniqueOrThrow({where:{code:'ADMIN'}});
 const pw='IsolatedFixture123!',passwordHash=await bcrypt.hash(pw,8);
 const tokens=new Map();
 for(const perm of new Set(checks.map(r=>r[1]))){
  const email='sidebar-role-'+tokens.size+'@example.test',arr=perm?[perm]:[];
  await prisma.user.create({data:{email,fullName:'Private RBAC fixture',passwordHash,role:{connect:{id:role.id}},emailVerifiedAt:new Date(),status:'ACTIVE',customPermissions:arr,deniedPermissions:role.permissions.filter(p=>!arr.includes(p))}});
  tokens.set(perm,await auth(email,pw));
 }
 for(const [name,perm,...routes] of checks){
  for(const path of routes){
   let [full,one]=await Promise.all([admin,tokens.get(perm)].map(t=>req.get('/api/v1'+path).set('Authorization','Bearer '+t)));
   assert.equal(full.status,200,name+' full admin '+path);
   assert.equal(one.status,200,name+' scoped role '+path+' '+(one.body.message??''));
   if(perm) {
     const none=await req.get('/api/v1'+path).set('Authorization','Bearer '+tokens.get(null));
     assert.equal(none.status,403,name+' unauthorized role '+path);
   }
  }
 }
 const bookings=tokens.get('admin.bookings.view');
 for(const path of ['/admin/inquiries','/admin/notifications/templates','/admin/notifications/email-logs','/admin/payments']){
   assert.equal((await req.get('/api/v1'+path).set('Authorization','Bearer '+bookings)).status,403,path);
 }
 const {randomUUID}=require('node:crypto');
 const id=randomUUID();
 let result=await req.patch('/api/v1/admin/inquiries/'+id).set('Authorization','Bearer '+tokens.get('admin.inquiries.view')).send({status:'CONTACTED'});
 assert.equal(result.status,403,'Inquiry view does not grant updates');
 console.log('PASS: all 13 sidebar modules and notification administration match their permission; ungranted reads and inquiry updates are denied.');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>prisma.$disconnect());
