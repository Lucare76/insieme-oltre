import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch({executablePath:process.env.UI_BROWSER_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const base=process.env.UI_BASE_URL||'http://127.0.0.1:3108';
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let saved=false,exported=false;
  await page.clock.install({time:new Date("2027-01-03T12:00:00Z")});
  await page.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   let data={items:[]};
   if(path.endsWith('/login'))data={user:{id:'u',name:'Test',role:'owner'},session:{access_token:'test',expires_at:Date.now()/1000+3600}};
   else if(path.endsWith('/adempimenti-fiscali')){
    if(route.request().method()==='POST'){
     const body=route.request().postDataJSON();
     if(body.action==='eon00'){assert.equal(body.year,2026);assert.equal(body.confirmed,true);assert.deepEqual(body.refunds,[{tax_code:'RSSMRA85T10A562S',original_year:2025,amount_cents:250}]);exported=true;return route.fulfill({contentType:'application/octet-stream',body:'synthetic test file'});}
     assert.equal(body.decision,'opposed');saved=true;data={ok:true};
    }
    else data={items:[{id:'m',date:'2026-12-10',account:'bank',category:'Donazioni',amount_cents:8000,description:'Donazione test',taxCode:'RSSMRA85T10A562S',status:saved?'opposed':'review',statusReason:saved?'Opposizione registrata':'Verifica',decision:saved?'opposed':null,version:1,receipt_id:null}],donors:[],total:0,pending:saved?0:1,history:[]};
   }
   await route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto(base+'/admin');await page.getByLabel('Nome utente',{exact:true}).fill('luca');await page.getByLabel('Password',{exact:true}).fill('PasswordPerTest123!');await page.getByRole('button',{name:'Entra nell’area soci'}).click();
  if(width<600)await page.getByRole('button',{name:'Menu sezioni'}).click();
  await page.getByRole('button',{name:'Adempimenti fiscali'}).click();
  const panel=page.getByRole('region',{name:'Adempimenti fiscali'});
  await panel.getByLabel('Anno d’imposta').selectOption('2026');
  await panel.getByRole('button',{name:'Carica / aggiorna prospetto'}).click();
  await panel.getByRole('button',{name:'Verifica',exact:true}).click();
  await panel.getByLabel('Decisione').selectOption('opposed');
  await panel.getByLabel(/Motivazione/).fill('Opposizione documentata');
  await panel.getByRole('button',{name:'Salva verifica fiscale'}).click();
  await panel.getByText('Verifica registrata.',{exact:true}).waitFor();assert.match(await panel.innerText(),/Opposizione registrata/);
  const generate=panel.getByRole('button',{name:'Genera file EON00 da controllare'});
  assert.equal(await generate.isEnabled(),false);
  await panel.getByLabel('Restituzioni di erogazioni (facoltativo)').fill('RSSMRA85T10A562S;2025;2,50');
  await panel.getByLabel(/Confermo dati ente/).check();
  const [download]=await Promise.all([page.waitForEvent('download'),generate.click()]);
  assert.equal(download.suggestedFilename(),'EON00-2026-DA-CONTROLLARE.txt');
  assert.ok(exported);assert.ok(saved);assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.close();
 }
 console.log('PASS: modulo fiscale desktop/mobile, opposizione e navigazione');
}finally{await browser.close();}
