// UI locale con API simulate: nessun dato o account reale.
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs UI_BASE_URL=http://127.0.0.1:3111 node tests/fundraising-mixed-ui.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3111','-H','127.0.0.1'],{stdio:'ignore'});
for(let attempt=0;attempt<100;attempt++){
 try{if((await fetch('http://127.0.0.1:3111/admin')).ok)break;}catch{}
 await new Promise(resolve=>setTimeout(resolve,100));
}
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.UI_BROWSER_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:960}});
  await context.addInitScript(()=>{
   localStorage.setItem('insieme_oltre_admin_session',JSON.stringify({access_token:'test',expires_at:Math.floor(Date.now()/1000)+3600}));
   localStorage.setItem('insieme_oltre_admin_session_times',JSON.stringify({loginAt:Date.now(),lastActivityAt:Date.now()}));
  });
  const page=await context.newPage();
  let movements=[],sales=[],writes=0,preview;
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const request=route.request(),url=new URL(request.url());let body={items:[]};
   if(url.pathname.endsWith('/me'))body={user:{id:'test',name:'Tesoriere',role:'accountant'}};
   else if(url.pathname.endsWith('/movements'))body={items:movements};
   else if(url.pathname.endsWith('/fundraising')){
    if(request.method()==='POST'){
     const input=request.postDataJSON();writes++;
     assert.equal(input.action,'sell_mixed');assert.equal(input.panettoni,2);assert.equal(input.candele,3);
     assert.equal(input.panettone_amount,'40');assert.equal(input.candela_amount,'15');
     movements=[{id:input.id,date:input.date,kind:'income',amount_cents:5500,account:'cash',category:'Raccolta fondi',project:input.project,description:'2 panettoni solidali + 3 candele solidali',fundraising_description:'Natale Solidale 2026: 2 panettoni solidali + 3 candele solidali',version:1,cancelled:false}];
     sales=[{id:'p',product:'panettone',quantity:2,amount_cents:4000,volunteer:'Luca',sale_date:input.date,account:'cash',movement_id:input.id},{id:'c',product:'candela',quantity:3,amount_cents:1500,volunteer:'Luca',sale_date:input.date,account:'cash',movement_id:input.id}];
     body={ok:true,movement_id:input.id};
    }else body={stock:[{product:'panettone',total_units:10,min_price_cents:2000},{product:'candela',total_units:10,min_price_cents:500}],sales};
   }else if(url.pathname.endsWith('/ricevute')){
    if(request.method()==='GET')body={items:[],issued_movement_ids:[],configured:true,mail_ready:true};
    else{preview=request.postDataJSON();return route.fulfill({contentType:'application/pdf',body:'%PDF-local-preview'});}
   }
   await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto((process.env.UI_BASE_URL||'http://127.0.0.1:3111')+'/admin');
  async function nav(name){
   if(width<600)await page.getByRole('button',{name:'Menu sezioni'}).click();
   await page.getByRole('button',{name,exact:true}).click();
  }
  await nav('Raccolte fondi');
  await page.getByLabel('Prodotti della consegna').selectOption('mixed');
  await page.getByLabel('Numero panettoni',{exact:true}).fill('2');
  await page.getByLabel('Numero candele',{exact:true}).fill('3');
  await page.getByLabel('Volontario che consegna').fill('Luca');
  await page.getByRole('button',{name:'Registra consegna mista e unico incasso'}).click();
  await page.getByText('Consegna mista registrata con un solo incasso.',{exact:false}).waitFor();
  assert.equal(writes,1);
  assert.equal(await page.getByRole('button',{name:'Registra consegna mista e unico incasso'}).isDisabled(),true);
  await nav('Ricevute');
  await page.getByRole('button',{name:'+ Nuova ricevuta'}).click();
  await page.getByLabel('Gestione dell’incasso').selectOption('existing');
  await page.getByLabel('Incasso registrato').selectOption(movements[0].id);
  assert.equal(await page.getByLabel('Tipo di ricevuta').inputValue(),'fundraising');
  assert.equal(await page.getByLabel('Metodo di pagamento').inputValue(),'cash');
  assert.equal(await page.getByLabel('Iniziativa, quantità').inputValue(),'Natale Solidale 2026: 2 panettoni solidali + 3 candele solidali');
  await page.getByLabel('Nome e cognome / ragione sociale').fill('Persona esempio');
  await page.getByLabel('Email del versante').fill('persona@example.org');
  await page.getByRole('checkbox').check();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Scarica anteprima PDF'}).click();await download;
  assert.equal(preview.description,'Natale Solidale 2026: 2 panettoni solidali + 3 candele solidali');
  assert.equal(preview.movement_id,movements[0].id);assert.equal(preview.source,'existing');
  assert.equal(preview.amount,undefined);assert.equal(writes,1);
  assert.equal(await page.getByRole('button',{name:'Emetti ricevuta',exact:true}).isEnabled(),true);
  assert.deepEqual(errors,[]);
  console.log(`OK ${width}px: consegna mista, unico incasso, quantità automatiche e anteprima`);
  await context.close();
 }
}finally{await browser.close();server.kill();}
