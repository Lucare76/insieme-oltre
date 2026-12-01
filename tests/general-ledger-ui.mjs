// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/general-ledger-ui.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3107','-H','127.0.0.1'],{stdio:'ignore'});let browser;
try{
 for(let i=0;i<150;i++){try{if((await fetch('http://127.0.0.1:3107/admin')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const role of ['owner','president']){
  const page=await browser.newPage({viewport:{width:390,height:900}});let post=null,cancelled=false;
  await page.addInitScript(()=>localStorage.setItem('insieme_oltre_admin_session',JSON.stringify({access_token:'test',expires_at:Date.now()/1000+3600})));
  await page.route('**/api/**',async route=>{const url=new URL(route.request().url()),path=url.pathname;let data={items:[]};
   if(path.endsWith('/me'))data={user:{id:'u',name:'Test',role}};
   else if(path.endsWith('/quote'))data={year:2026,people:[{id:'p',full_name:'Socio Test',admitted_on:'2026-01-01',ended_on:null,paid:!cancelled}],fees:cancelled?[]:[{id:'f',person_id:'p',movement_id:'m',full_name:'Socio Test',fee_year:2026,amount_cents:2000,paid_on:'2026-11-27',payment_account:'cash',email:'',mail_status:null}],cancelled_fees:[],count:cancelled?0:1,total_cents:cancelled?0:2000};
   else if(path.endsWith('/promemoria'))data={setting:null,deliveries:[]};
   else if(path.endsWith('/movements')){if(route.request().method()==='POST'){post=route.request().postDataJSON();cancelled=true;data={ok:true,membership_fee_cancelled:true}}else data={items:[{id:'m',version:3,cancelled:false}]};}
   await route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto('http://127.0.0.1:3107/admin/libri-sociali');await page.getByRole('button',{name:'Quote associative',exact:true}).click();
  const section=page.getByRole('region',{name:'Quote associative'});await section.getByText('Socio Test',{exact:false}).first().waitFor();
  if(role==='owner'){page.once('dialog',d=>d.accept());await section.getByRole('button',{name:'Annulla quota mai versata'}).click();await section.getByText(/Quota e incasso annullati/).waitFor();assert.equal(post.id,'m');assert.equal(post.version,3);assert.match(post.cancel_reason,/mai versata/)}else assert.equal(await section.getByRole('button',{name:'Annulla quota mai versata'}).count(),0);
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const base={date:'2026-01-01',created_at:'2026-01-01T10:00:00Z',description:'Verifica',project:'',category:'Altro',version:1,cancelled:false,cancellation_reason:null};
 const items=[{...base,id:'a',kind:'opening',account:'cash',amount_cents:5000},{...base,id:'b',kind:'income',account:'bank',amount_cents:2000,financial:true},{...base,id:'c',kind:'expense',account:'cash',amount_cents:1000}];
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let data={items:[]};if(path.endsWith('/login'))data={user:{id:'u',name:'Test',role:'owner'},session:{access_token:'test',expires_at:Date.now()/1000+3600}};else if(path.endsWith('/movements'))data={items};else if(path.endsWith('/anticipazioni'))data={advances:[],payments:[]};await route.fulfill({contentType:'application/json',body:JSON.stringify(data)})});
 await page.goto('http://127.0.0.1:3107/admin');await page.getByLabel('Nome utente',{exact:true}).fill('luca');await page.getByLabel('Password',{exact:true}).fill('PasswordPerTest123!');await page.getByRole('button',{name:'Entra nell’area soci'}).click();await page.getByRole('button',{name:'Contabilità',exact:true}).click();await page.setViewportSize({width:390,height:900});
 const ledger=page.getByRole('region',{name:'Libro mastro'});await ledger.getByText(/Saldo complessivo: Cassa/).waitFor();assert.match(await ledger.innerText(),/Cassa 40,00.*Banca 20,00/s);await ledger.getByText('Confronta con i soldi effettivi').click();await ledger.getByLabel('Contanti effettivi (€)').fill('35');assert.match(await ledger.innerText(),/Differenza cassa: -5,00/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);await page.close();
 console.log('PASS: annullamento quota, permessi e mastro mobile');
}finally{await browser?.close();server.kill()}
