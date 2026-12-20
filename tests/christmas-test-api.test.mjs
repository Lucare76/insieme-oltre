import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {GET,POST}=require(process.env.CHRISTMAS_TEST_BUILD+'/app/api/associazione/auguri/route.js');
const original=global.fetch;
after(()=>global.fetch=original);
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://database.test',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'server-secret',BREVO_API_KEY:'brevo-secret',CONTACT_FROM_EMAIL:'info@example.org',ADMIN_ALLOWED_EMAIL:'owner@example.org'});
const request=(changes={},auth=true)=>new Request('https://site.test/api/associazione/auguri',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer user'}:{})},body:JSON.stringify({action:'send_test',confirm_recipient:'luca_renna@hotmail.com',...changes})});
test('test fisso: autenticazione, singolo invio concorrente, testo e immagine, nessun altro destinatario',async()=>{
 let queued=true,emails=[],role='owner';
 global.fetch=async(url,init={})=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'actor',email:role==='owner'?'owner@example.org':'member@example.org'});
  if(url.includes('/association_members?'))return Response.json([{name:'Member',role:'member',active:true,activated_at:'2026-01-01'}]);
  if(url.startsWith('https://database.test/rest/v1/association_christmas_test_deliveries')){
   if(init.method==='PATCH'&&url.includes('status=eq.queued')){const found=queued;queued=false;return Response.json(found?[{id:'one',status:'sending'}]:[]);}
   if(init.method==='PATCH')return new Response(null,{status:204});
   return Response.json([{id:'one',status:queued?'queued':'accepted'}]);
  }
  if(url==='https://api.brevo.com/v3/smtp/email'){emails.push(JSON.parse(init.body));return Response.json({messageId:'provider-1'},{status:201});}
  throw Error('Unexpected request');
 };
 assert.equal((await GET(new Request('https://site.test/api/associazione/auguri'))).status,401);
 assert.equal((await POST(request({},false))).status,401);
 assert.equal((await POST(request({confirm_recipient:'other@example.org'}))).status,400);
 role='member';assert.equal((await POST(request())).status,403);role='owner';
 const results=await Promise.all([POST(request()),POST(request())]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(emails.length,1);
 assert.deepEqual(emails[0].to,[{email:'luca_renna@hotmail.com',name:'Luca'}]);
 assert.ok(emails[0].htmlContent.includes('insieme-oltre-logo.png'));
 assert.ok(emails[0].htmlContent.includes('natale-2026-oro.jpg'));
 assert.ok(!emails[0].htmlContent.includes('/gruppo/'));
 assert.ok(emails[0].textContent.includes('Questa è una prova'));
 assert.ok(!emails[0].htmlContent.includes('{{ unsubscribe }}'));
 assert.equal((await POST(request())).status,409);assert.equal(emails.length,1);
});
test('capability scaduta o errata non invia; un timeout resta incerto e non riparte',async()=>{
 let queued=true,attempts=0,state;
 global.fetch=async(url,init={})=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'actor',email:'owner@example.org'});
  if(url.includes('/association_christmas_test_deliveries')){
   if(url.includes('capability_hash=eq.'))return Response.json([]);
   if(url.includes('status=eq.queued')){const found=queued;queued=false;return Response.json(found?[{id:'one'}]:[]);}
   state=JSON.parse(init.body).status;return new Response(null,{status:204});
  }
  if(url==='https://api.brevo.com/v3/smtp/email'){attempts++;throw new Error('timeout');}
  throw Error('Unexpected request');
 };
 assert.equal((await POST(request({test_token:'A'.repeat(43)},false))).status,409);
 assert.equal(attempts,0);
 const res=await POST(request());assert.equal(res.status,503);assert.equal(state,'unknown');
 assert.equal((await POST(request())).status,409);assert.equal(attempts,1);
});
test('la prova richiesta per Annalisa non riusa quella di Luca e resta vincolata al destinatario',async()=>{
 let emails=[],claimed=false;
 global.fetch=async(url,init={})=>{
  if(url.includes('/association_christmas_test_deliveries')){
   if(url.includes('status=eq.queued')){
    assert.ok(url.includes('recipient_email=eq.annalisaileniaiacono%40gmail.com'));
    assert.ok(url.includes('capability_hash=eq.'));
    const found=!claimed;claimed=true;return Response.json(found?[{id:'annalisa-job'}]:[]);
   }
   return new Response(null,{status:204});
  }
  if(url==='https://api.brevo.com/v3/smtp/email'){emails.push(JSON.parse(init.body));return Response.json({messageId:'annalisa-1'},{status:201});}
  throw Error('Unexpected request');
 };
 const input={confirm_recipient:'annalisaileniaiacono@gmail.com',test_token:'A'.repeat(43)};
 const res=await POST(request(input,false));assert.equal(res.status,200);
 assert.deepEqual(emails[0].to,[{email:'annalisaileniaiacono@gmail.com',name:'Annalisa'}]);
 assert.equal((await POST(request(input,false))).status,409);assert.equal(emails.length,1);
});
