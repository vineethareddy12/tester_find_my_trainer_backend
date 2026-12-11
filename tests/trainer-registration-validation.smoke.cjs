const assert=require('node:assert/strict');
if(process.env.FMT_ISOLATED_TRAINER_FLOW!=='1'||!process.env.DATABASE_URL.endsWith('/fmt_trainer_flow_test'))throw Error('Use isolated QA');
const { prisma }=require('../src/config/database');
const { createApp }=require('../src/app');
const { emailService }=require('../src/integrations/email/email.service');
let sent=0;const tags={};
emailService.send=async message=>{sent++;const t=message.text?.match(/verify-email\?token=([^\s]+)/);if(t)tags[message.to]=t[1];};
const r=require('supertest')(createApp());
const valid={role:'TRAINER',fullName:'Priya QA',email:'registration-qa@example.test',password:'QaFixture123!',city:'Bengaluru',phone:'+1 202-555-0142'};
async function post(path,body,status,label){
 const out=await r.post('/api/v1/auth/'+path).send(body);
 console.log(label+': '+out.status+' '+(out.body.message??'')+' '+(out.body.details?JSON.stringify(out.body.details):''));
 assert.equal(out.status,status,label);
 return out.body;
}
(async()=>{
 const cases=[
 ['empty name',{fullName:' '},400],
 ['invalid email',{email:'not-an-email'},400],
 ['password too short',{password:'Abcd12'},400],
 ['password missing uppercase',{password:'abcdefg123'},400],
 ['phone blank as browser sends it',{phone:''},400],
 ['phone alphabetical',{phone:'abcdefg',email:'qa-alpha-phone@example.test'},400],
 ['phone omitted',{phone:undefined},400],
 ['formatted international accepted',{phone:'+1 (202) 555-0143',email:'qa-international@example.test'},201],
 ['Indian mobile accepted',{phone:'98765 43210',email:'qa-india@example.test'},201],
 ['too many phone digits',{phone:'+1234567890123456'},400],
 ['missing applicant type',{role:'APPLICANT'},400],
 ['applicant phone blank stays optional',{role:'APPLICANT',applicantType:'INDIVIDUAL',phone:'',email:'qa-applicant@example.test'},201],
 ['unsupported registration role',{role:'OTHER'},400],
 ['name numeric',{fullName:'12345',email:'qa-numeric-name@example.test'},400],
 ['name in Telugu',{fullName:'వినీత రెడ్డి',email:'qa-unicode-name@example.test'},201],
 ['password above safe limit',{password:'Abb1'+ 'x'.repeat(69)},400],
 ['name above 120',{fullName:'A'.repeat(121)},400],
 ['city above 100',{city:'A'.repeat(101)},400],
 ['expertise above 150',{primaryExpertise:'A'.repeat(151)},400],
 ['valid trainer',{email:valid.email},201],
 ['duplicate email different case',{email:valid.email.toUpperCase()},409],
 ];
 for (const [label,changes,status] of cases)await post('register',{...valid,...changes},status,label);
 assert.equal(sent,5);
 const india=await prisma.user.findUniqueOrThrow({where:{email:'qa-india@example.test'}});
 assert.equal(india.phone,'+919876543210');
 const international=await prisma.user.findUniqueOrThrow({where:{email:'qa-international@example.test'}});
 assert.equal(international.phone,'+12025550143');
 const inline=await post('register',{...valid,phone:''},400,'field-level phone error');
 assert.equal(inline.details.phone[0],'Phone number is required for trainers');
 const token=tags[valid.email];assert(token);
 await post('login',{email:valid.email,password:valid.password},403,'unverified trainer login');
 await post('verify-email',{token},200,'valid verification');
 await post('verify-email',{token},400,'verification link is single use');
 await post('login',{email:valid.email,password:valid.password},200,'verified trainer login');
 console.log('PASS: registration field rules, phone normalization, and email verification.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());
