// Isolated PostgreSQL fixture only; never run against customer data.
const assert=require('node:assert/strict'), fs=require('node:fs');
if(process.env.FMT_ISOLATED_TRAINER_FLOW!=='1'||!process.env.DATABASE_URL.endsWith('/fmt_trainer_flow_test'))throw Error('Use the isolated trainer flow DB');
const {prisma}=require('../src/config/database');
const {createApp}=require('../src/app');
const request=require('supertest')(createApp());
const {emailService}=require('../src/integrations/email/email.service');
let verify;
emailService.send=async msg=>{const t=msg.text?.match(/verify-email\?token=([^\s]+)/);if(t)verify=t[1];};
const base='/api/v1', pw='LocalFixture123!';
const call=async(method,url,status,token,body)=>{
 let req=request[method](base+url);
 if(token)req=req.set('Authorization','Bearer '+token);
 if(body)req=req.send(body);
 const r=await req;
 assert.equal(r.status,status,method+' '+url+' '+JSON.stringify(r.body).slice(0,500));
 return r.body.data;
};
const login=async(email,password=pw)=>(await call('post','/auth/login',200,null,{email,password})).accessToken;
async function register(email,role,fullName){
 verify=undefined;
 const u=await call('post','/auth/register',201,null,{email,password:pw,role,fullName,...(role==='TRAINER'?{phone:'+1 202-555-0142'}:{}),...(role==='APPLICANT'?{applicantType:'INDIVIDUAL'}:{})});
 assert(verify);
 await call('post','/auth/verify-email',200,null,{token:verify});
 return {uid:u.user.id,token:await login(email)};
}
async function upload(auth,route,complete,file,mime,extra={}){
 const bin=fs.readFileSync(file),fileName=file.split('/').pop();
 const u=await call('post',route,201,auth,{fileName,mimeType:mime,sizeBytes:bin.length,...extra});
 const id=u.uploadId;
 const r=await request.post(base+route).query({uploadId:id}).set('Authorization','Bearer '+auth).field('uploadId',id).attach('file',bin,{filename:fileName,contentType:mime});
 assert.equal(r.status,200,JSON.stringify(r.body));
 return {id,data:await call('post',complete.replace(':uploadId',id),200,auth,{uploadId:id})};
}
(async()=>{
 const admin=await login(process.env.ADMIN_SEED_EMAIL,process.env.ADMIN_SEED_PASSWORD);
 const t=await register('trainer@example.test','TRAINER','Onboarding Fixture Trainer');
 const a=await register('applicant@example.test','APPLICANT','Onboarding Fixture Learner');
 const contact=await call('patch','/trainer/profile',200,t.token,{
   fullName:'Trainer Contact Updated',phone:'+919876543210',email:'must-not-change@example.test',
 });
 assert.equal(contact.fullName,'Trainer Contact Updated');
 assert.equal(contact.phone,'+919876543210');
 assert.equal(contact.email,'trainer@example.test');
 assert.equal((await call('get','/trainer/profile',200,t.token)).phone,'+919876543210');
 await call('patch','/trainer/profile',200,t.token,{fullName:'Onboarding Fixture Trainer'});

 const p=await prisma.trainerProfile.findUniqueOrThrow({where:{userId:t.uid}});
 const adminP='/admin/trainers/'+p.id, publicP='/public/trainers/'+p.id;
 await call('get',publicP,404);
 const schedule={interviewerName:'Fixture Admin',interviewScheduledAt:new Date(Date.now()+3600000).toISOString()};
 for (const [tok,status] of [[null,401],[t.token,403],[a.token,403]]) {
  await call('post',adminP+'/interview/schedule',status,tok,schedule);
 }
 await call('post',adminP+'/interview/schedule',400,admin,schedule);
 for(const bad of [{...schedule,interviewerName:' '},{...schedule,interviewerName:'x'.repeat(121)},{...schedule,interviewScheduledAt:'garbage'},{...schedule,interviewScheduledAt:'2028-02-01'},{...schedule,interviewScheduledAt:new Date(Date.now()-1000).toISOString()},{...schedule,interviewNotes:'x'.repeat(1001)}]){
  await call('post',adminP+'/interview/schedule',400,admin,bad);
 }
 await call('post',adminP+'/interview/complete',400,admin,{result:'PASSED'});
 await call('post',adminP+'/mark-ready',400,admin,{});
 await call('post',adminP+'/account-decision',400,admin,{decision:'MORE_INFO_REQUIRED'});
 await call('post',adminP+'/account-decision',200,admin,{decision:'MORE_INFO_REQUIRED',notes:'Please verify your teaching experience.'});
 await call('post',adminP+'/account-decision',400,admin,{decision:'REJECTED'});
 await call('post',adminP+'/account-decision',200,admin,{decision:'REJECTED',notes:'A fixture assessment decision.'});
 await call('post',adminP+'/account-decision',200,admin,{decision:'APPROVED'});
 const testZero=await register('zero@example.test','TRAINER','Zero Years Fixture');
 const zeroId=(await prisma.trainerProfile.findUniqueOrThrow({where:{userId:testZero.uid}})).id;
 const zeroP='/admin/trainers/'+zeroId;
 const form={headline:'SQL Trainer',primaryExpertise:'SQL',bio:'Teaches SQL fundamentals and supports practice exercises.',city:'Bengaluru'};
 const prefs={expectedFee:2500,expectedCurrency:'INR',preferredModes:['ONLINE'],preferredBatches:['ONE_TO_ONE'],availableFromMonth:'2027-01',availableToMonth:'2027-06'};
 const cat=await prisma.skill.findUniqueOrThrow({where:{slug:'postgresql'}});
 await call('patch','/trainer/profile',200,testZero.token,form);
 await call('post','/trainer/skills',201,testZero.token,{skillId:cat.id,proficiencyLevel:'ADVANCED',yearsExperience:1});
 await call('post','/trainer/onboarding-preferences',200,testZero.token,prefs);
 const missingReadiness=(await call('get','/trainer/dashboard',200,testZero.token)).interviewReadiness;
 assert.equal(missingReadiness.ready,false);
 assert.deepEqual(missingReadiness.checks.filter(check=>!check.done).map(check=>check.key),['experience']);
 assert.deepEqual(missingReadiness,(await call('get',zeroP,200,admin)).interviewReadiness);
 await call('post',zeroP+'/interview/schedule',400,admin,schedule);
 await call('patch','/trainer/profile',400,testZero.token,{totalExperienceYears:-1});
 await call('patch','/trainer/profile',400,testZero.token,{totalExperienceYears:61});
 await call('patch','/trainer/profile',400,testZero.token,{totalExperienceYears:null});
 await call('patch','/trainer/profile',200,testZero.token,{totalExperienceYears:0});
 assert.equal((await call('get','/trainer/profile',200,testZero.token)).experienceProvided,true);
 const dashboard=()=>call('get','/admin/dashboard-overview',200,admin);
 const beforeScheduling=await dashboard();
 assert.equal(beforeScheduling.readyForInterviewCount,1);
 assert.equal(beforeScheduling.scheduledInterviewCount,0);
 assert.equal(beforeScheduling.trainerProgressList.find(row=>row.id===zeroId).readyToInterview,true);
 const detail=await call('get',zeroP,200,admin);
 assert.equal(detail.interviewReadiness.ready,true);assert.equal(detail.documents.length,0);
 assert.deepEqual((await call('get','/trainer/dashboard',200,testZero.token)).interviewReadiness,detail.interviewReadiness);
 assert.equal(detail.totalExperienceYears,0);
 const pending=await call('get','/admin/trainers?search=Zero%20Years',200,admin);
 assert(pending.some(row=>row.id===zeroId));
 await call('post',zeroP+'/interview/schedule',200,admin,schedule);
 const afterScheduling=await dashboard();
 assert.equal(afterScheduling.readyForInterviewCount,0);
 assert.equal(afterScheduling.scheduledInterviewCount,1);
 assert.equal(afterScheduling.trainerProgressList.find(row=>row.id===zeroId).interviewStatus,'SCHEDULED');
 const interviews=await call('get','/admin/interviews?status=SCHEDULED',200,admin);
 assert(interviews.some(row=>row.id===zeroId));
 await call('patch',zeroP+'/status',200,admin,{suspend:true});
 await call('post',zeroP+'/interview/schedule',400,admin,schedule);
 await call('patch',zeroP+'/status',200,admin,{suspend:false});
 await call('post',zeroP+'/profile-decision',400,admin,{decision:'APPROVED'});
 await call('post',zeroP+'/profile-decision',400,admin,{decision:'REJECTED'});
 await call('post',zeroP+'/profile-decision',200,admin,{decision:'REJECTED',notes:'Test profile returned for review'});
 await prisma.trainerProfile.update({where:{id:zeroId},data:{interviewScheduledAt:new Date(Date.now()-1000)}});
 await call('post',zeroP+'/interview/complete',400,admin,{result:'ON_HOLD'});
 await call('post',zeroP+'/interview/complete',200,admin,{result:'ON_HOLD',interviewNotes:'Follow up on course scope'});
 const followup=await call('post',zeroP+'/interview/schedule',200,admin,schedule);
 assert.equal(followup.interviewResult,null);
 assert.equal(followup.interviewCompletedAt,null);
 await prisma.trainerProfile.update({where:{id:zeroId},data:{interviewScheduledAt:new Date(Date.now()-1000)}});
 await call('post',zeroP+'/interview/complete',400,admin,{result:'FAILED'});
 const failed=await call('post',zeroP+'/interview/complete',200,admin,{result:'FAILED',interviewNotes:'Test: not aligned with teaching requirements.'});
 assert.equal(failed.accountStatus,'REJECTED');
 await call('post',zeroP+'/interview/complete',400,admin,{result:'PASSED'});
 await call('delete',zeroP,403,testZero.token);
 await call('delete',zeroP,200,admin);
 await call('get',zeroP,404,admin);
 console.log('PASS: Admin list/detail/interview list, permissions, invalid inputs, incomplete and suspended profiles, explicit zero, decisions, on-hold follow-up, failed outcome and fixture deletion.');

 await call('post',adminP+'/profile-decision',400,admin,{decision:'APPROVED'});
 await call('patch','/trainer/profile',200,t.token,{headline:'PostgreSQL Trainer',primaryExpertise:'PostgreSQL',bio:'A training professional specializing in relational databases and SQL.',city:'Hyderabad',country:'India',languages:['English'],totalExperienceYears:5});
 await call('post','/trainer/experience',201,t.token,{organization:'Example Academy',roleTitle:'SQL Instructor',startDate:'2020-01-01',isCurrent:true});
 await upload(t.token,'/trainer/profile/photo/upload-authorize','/trainer/profile/photo/uploads/:uploadId/upload-complete','/tmp/fmt-browser-photo.png','image/png');
 for(const purpose of ['RESUME','CERTIFICATE']){
  const f=await upload(t.token,'/trainer/document-uploads/upload-authorize','/trainer/document-uploads/:uploadId/upload-complete','/tmp/fmt-browser-certificate.pdf','application/pdf',{purpose});
  if(purpose==='RESUME') await call('post','/trainer/profile/documents',201,t.token,{documentType:'RESUME',uploadId:f.id});
  else await call('post','/trainer/certifications',201,t.token,{title:'SQL Certificate',issuingBody:'Example Academy',uploadId:f.id});
 }
 await call('post',adminP+'/account-decision',200,admin,{decision:'APPROVED'});
 await call('post',adminP+'/profile-decision',400,admin,{decision:'APPROVED'});
 const skill=await prisma.skill.findUniqueOrThrow({where:{slug:'postgresql'}});
 await call('put','/trainer/modes',200,t.token,{onlineEnabled:true,onlinePlatforms:['Zoom'],primaryTimeZone:'Asia/Kolkata',offlineEnabled:false});
 const ts=await call('post','/trainer/skills',201,t.token,{skillId:skill.id,proficiencyLevel:'ADVANCED',yearsExperience:5});
 await call('post','/trainer/onboarding-preferences',200,t.token,{expectedFee:2500,expectedCurrency:'INR',preferredModes:['ONLINE'],preferredBatches:['ONE_TO_ONE','GROUP'],availableFromMonth:'2027-01',availableToMonth:'2027-06'});
 const ready=await call('get',adminP,200,admin);
 assert(ready.interviewReadiness.ready);
 const interviewDate=new Date(Date.now()+86400000).toISOString();
 await call('post',adminP+'/interview/schedule',200,admin,{interviewerName:'Fixture Admin',interviewScheduledAt:interviewDate});
 await call('post',adminP+'/interview/complete',400,admin,{result:'PASSED'});
 // Simulate time elapsing only in the disposable database, not the auth clock.
 await prisma.trainerProfile.update({where:{id:p.id},data:{interviewScheduledAt:new Date(Date.now()-1000)}});
 await call('post',adminP+'/interview/complete',200,admin,{result:'PASSED'});
 await call('post',adminP+'/interview/complete',400,admin,{result:'PASSED'});
 await call('post',adminP+'/profile-decision',400,admin,{decision:'REJECTED',fields:['BOGUS'],notes:'Sent only by the test.'});
 const requestNote='Add one example of a SQL lesson you have taught.';
 const requested=await call('post',adminP+'/profile-decision',200,admin,{decision:'REJECTED',fields:['BIO','EXPERIENCE','BIO'],notes:requestNote});
 assert.equal(requested.profileApprovalStatus,'REJECTED');
 const trainerReview=await call('get','/trainer/dashboard',200,t.token);
 const adminReview=await call('get',adminP,200,admin);
 assert.deepEqual(trainerReview.profileReviewFields,['BIO','EXPERIENCE']);
 assert.deepEqual(trainerReview.profileReviewFields,adminReview.profileReviewFields);
 assert.equal(trainerReview.profileReviewNotes,requestNote);
 assert.equal(adminReview.profileReviewNotes,requestNote);
 await call('patch','/trainer/profile',200,t.token,{bio:'Worked on a reviewed SQL lesson focused on introductory joins.'});
 assert.equal((await call('get','/trainer/dashboard',200,t.token)).profileApprovalStatus,'REJECTED');
 const verified=await call('post',adminP+'/profile-decision',200,admin,{decision:'APPROVED'});
 assert.equal(verified.profileApprovalStatus,'APPROVED');
 assert.equal(verified.isPublished,false);
 assert.deepEqual(verified.profileReviewFields,[]);
 console.log('PASS: field-specific feedback shared, profile edits do not auto-verify, manual verification does not publish.');

 await call('patch',adminP+'/publish',400,admin,{isPublished:true});
 const demo=await call('post','/trainer/demos',201,t.token,{trainerSkillId:ts.id,title:'PostgreSQL intro'});
 const video=await upload(t.token,'/trainer/demos/upload-authorize','/trainer/demos/'+demo.id+'/upload-complete','/tmp/fmt-browser-demo.mp4','video/mp4',{demoId:demo.id});
 assert.equal(video.data.status,'READY');
 await call('get',publicP,404);
 await call('patch','/admin/demos/'+demo.id+'/review',400,admin,{decision:'REJECTED',versionId:video.data.versionId});
 await call('patch','/admin/demos/'+demo.id+'/review',200,admin,{decision:'REJECTED',versionId:video.data.versionId,notes:'Please improve the clarity of the demonstration.'});
 await call('patch',adminP+'/publish',400,admin,{isPublished:true});
 const replacement=await upload(t.token,'/trainer/demos/upload-authorize','/trainer/demos/'+demo.id+'/upload-complete','/tmp/fmt-browser-demo.mp4','video/mp4',{demoId:demo.id});
 assert.equal(replacement.data.status,'READY');
 await call('patch','/admin/demos/'+demo.id+'/review',200,admin,{decision:'APPROVED',versionId:replacement.data.versionId});
 await call('post',adminP+'/mark-ready',200,admin,{});
 await call('patch',adminP+'/publish',200,admin,{isPublished:true});
 const published=await call('get',publicP,200);
 assert.equal(published.approvedDemos.length,1);
 assert.equal(published.offerings.length,0);
 assert(!published.documents);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 for (const [trainingType,learnersCount,startTime,endTime] of [['ONE_TO_ONE',1,'10:00','11:00'],['GROUP',6,'14:00','15:00']]){
  const booking=await call('post','/bookings/requests',201,a.token,{trainerId:p.id,trainerSkillId:ts.id,trainingMode:'ONLINE',trainingType,learnersCount,timeZone:'Asia/Kolkata'});
  assert.equal(booking.preferredDate,null);
  assert.equal(booking.trainingOfferingId??null,null);
  const b='/admin/bookings/'+booking.id;
  await call('post',b+'/assign',200,admin,{});
  await call('post',b+'/confirm',409,admin,{meetingLinkOrVenue:'https://example.test/session'});
  const proposedTime={date,startTime,endTime};
  const decision='/bookings/'+booking.id+'/schedule-proposal/decision';
  await call('post',b+'/schedule-proposal',409,admin,proposedTime);
  await call('patch',b+'/pricing',400,admin,{finalFee:null,currency:'INR'});
  const initialFee=trainingType==='GROUP'?0:1600;
  await call('patch',b+'/pricing',200,admin,{finalFee:initialFee,currency:'INR',trainerPayoutFee:875});
  let proposed=await call('post',b+'/schedule-proposal',200,admin,proposedTime);
  assert.equal(proposed.scheduleProposal.applicantFee,initialFee);
  await call('post',decision,200,a.token,{proposalId:proposed.scheduleProposal.id,accepted:true});
  let finalFee=initialFee;
  if(trainingType==='ONE_TO_ONE'){
   const previousId=proposed.scheduleProposal.id;
   finalFee=1700;
   const changed=await call('patch',b+'/pricing',200,admin,{finalFee,currency:'INR',trainerPayoutFee:875,notes:'Internal payout note 875'});
   assert.equal(changed.scheduleProposal.status,'STALE');
   assert(JSON.stringify(changed.statusHistory).includes('Internal payout note 875'));
   const applicant=await call('get','/bookings/'+booking.id,200,a.token);
   assert.equal(applicant.trainerPayoutFee,null);
   assert(!JSON.stringify(applicant.statusHistory).includes('875'));
   assert(applicant.statusHistory.every(h=>h.metadata===null));
   await call('post',decision,409,a.token,{proposalId:previousId,accepted:true});
   await call('post',b+'/confirm',409,admin,{meetingLinkOrVenue:'https://example.test/session'});
   proposed=await call('post',b+'/schedule-proposal',200,admin,proposedTime);
   assert.equal(proposed.scheduleProposal.applicantFee,finalFee);
   assert.notEqual(proposed.scheduleProposal.id,previousId);
   await call('post',decision,200,a.token,{proposalId:proposed.scheduleProposal.id,accepted:true});
   const payoutOnly=await call('patch',b+'/pricing',200,admin,{finalFee,currency:'INR',trainerPayoutFee:900});
   assert.equal(payoutOnly.scheduleProposal.status,'ACCEPTED');
   await call('post',b+'/confirm',409,admin,{meetingLinkOrVenue:'https://example.test/session',finalFee:1800});
  }
  const confirmed=await call('post',b+'/confirm',200,admin,{meetingLinkOrVenue:'https://example.test/session'});
  assert.equal(confirmed.confirmation.finalFee,finalFee);
  await call('patch',b+'/pricing',409,admin,{finalFee:finalFee+100,currency:'INR'});
  const trainerDetail=await call('get','/trainer/bookings/'+booking.id,200,t.token);
  assert.equal(trainerDetail.adminQuotedFee,null);
  assert.equal(trainerDetail.trainerPayoutFee,trainingType==='GROUP'?875:900);
  assert.equal(trainerDetail.scheduleProposal,null);
  assert(trainerDetail.statusHistory.every(h=>h.metadata===null));
  const sessions=await call('get','/trainer/sessions',200,t.token);
  assert((sessions.items??sessions).some(x=>x.id===booking.id));
  const completionRoute=b+'/complete';
  const pending=await call('get',b,200,admin);
  const {sessionWindow}=require('../src/modules/bookings/bookings.coordination');
  assert.equal(pending.confirmedSessionEndsAt,sessionWindow(date,startTime,endTime,'Asia/Kolkata').to.toISOString());
  await call('post',completionRoute,409,admin,{});
  assert.equal(await prisma.bookingStatusHistory.count({where:{bookingId:booking.id,toStatus:'COMPLETED'}}),0);
  if (trainingType==='ONE_TO_ONE'){
   const pastDate=new Date(Date.now()-2*86400000).toISOString().slice(0,10);
   await prisma.$transaction([
    prisma.booking.update({where:{id:booking.id},data:{confirmedDate:new Date(pastDate),confirmedStartUtc:null,confirmedEndUtc:null}}),
    prisma.bookingConfirmation.update({where:{bookingId:booking.id},data:{confirmedDate:new Date(pastDate)}}),
   ]);
   const results=await Promise.all([call('post',completionRoute,200,admin,{}),call('post',completionRoute,200,admin,{})]);
   assert(results.every(result=>result.status==='COMPLETED'));
   assert.equal(await prisma.bookingStatusHistory.count({where:{bookingId:booking.id,toStatus:'COMPLETED'}}),1);
   const body={bookingId:booking.id,rating:4,title:'Preview synthetic review',comment:'Review moderation QA'};
   const eligible=await call('get','/reviews/eligible-bookings',200,a.token);
   assert(eligible.some(row=>row.bookingId===booking.id));
   await call('post','/reviews',400,a.token,{bookingId:booking.id,rating:0});
   const review=await call('post','/reviews',201,a.token,body);
   assert.equal(review.status,'PENDING');
   await call('post','/reviews',409,a.token,body);
   assert.equal((await call('get',publicP,200)).reviews.length,0);
   await call('patch','/admin/reviews/'+review.id+'/moderate',200,admin,{action:'APPROVE'});
   const publicReview=(await call('get',publicP,200)).reviews[0];
   assert.equal(publicReview.comment,body.comment);
   assert.equal(publicReview.reviewerName,'Verified learner');
   assert(!('bookingId' in publicReview) && !('applicantEmail' in publicReview));
   await call('patch','/admin/reviews/'+review.id+'/moderate',200,admin,{action:'HIDE'});
   assert.equal((await call('get',publicP,200)).reviews.length,0);
  } else {
   // Simulates data written before the early-completion fix. New code must not rely on status alone.
   await prisma.booking.update({where:{id:booking.id},data:{status:'COMPLETED',confirmedEndUtc:null}});
   const eligible=await call('get','/reviews/eligible-bookings',200,a.token);
   assert(!eligible.some(row=>row.bookingId===booking.id));
   await call('post','/reviews',400,a.token,{bookingId:booking.id,rating:4});
  }

 }
 await call('patch',adminP+'/publish',200,admin,{isPublished:false});
 await call('get',publicP,404);
 const applicantEmail='applicant@example.test';
 const applicantPath='/admin/applicants/'+(await prisma.applicantProfile.findUniqueOrThrow({where:{userId:a.uid}})).id;
 const originalSummary=(await call('get',applicantPath,200,admin)).bookingSummary;
 const phoneLogin=await request.post(base+'/auth/login').send({email:applicantEmail,password:pw});
 assert.equal(phoneLogin.status,200);
 const previousCookie=phoneLogin.headers['set-cookie'][0].split(';')[0];
 const phoneToken=phoneLogin.body.data.accessToken;
 await call('patch',applicantPath+'/status',200,admin,{status:'SUSPENDED'});
 await call('get','/auth/me',401,a.token);
 await call('post','/auth/login',403,null,{email:applicantEmail,password:pw});
 const reactivated=await call('patch',applicantPath+'/status',200,admin,{status:'ACTIVE'});
 assert.deepEqual(reactivated.bookingSummary,originalSummary);
 await call('get','/auth/me',401,a.token);
 await call('get','/auth/me',401,phoneToken);
 assert.equal((await request.post(base+'/auth/refresh').set('Cookie',previousCookie)).status,401);
 const freshApplicantToken=await login(applicantEmail);
 await call('patch',applicantPath+'/status',200,admin,{status:'ACTIVE'});
 await call('get','/auth/me',200,freshApplicantToken);
 console.log('PASS: Suspension revokes all old applicant sessions; reactivation requires a fresh login and preserves bookings.');
 console.log('PASS: review eligibility handles early-completed legacy bookings; rating, moderation, publication and privacy checks passed.');
 console.log('PASS: future completion blocked and concurrent retries create one completion record for a past legacy booking.');
 console.log('PASS: registration, verification, profile photo/resume/certificate, stage 1, skills, interview, stage 2, local MP4, demo approval, publish, individual and team bookings (no offerings), schedule agreement and trainer sessions.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());
