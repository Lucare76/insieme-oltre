// UI locale con API simulate: nessun dato, incasso o account reale.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const port=process.env.UI_PORT||'3111', base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',port,'-H','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let attempt=0;attempt<100;attempt++){
  try{if((await fetch(base+'/admin')).ok)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
 browser=await chromium.launch({executablePath:process.env.UI_BROWSER_EXECUTABLE_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [1366,390]){
  const context=await browser.newContext({viewport:{width,height:960}});
  await context.addInitScript(()=>{
   localStorage.setItem('insieme_oltre_admin_session',JSON.stringify({access_token:'test',expires_at:Math.floor(Date.now()/1000)+3600}));
   localStorage.setItem('insieme_oltre_admin_session_times',JSON.stringify({loginAt:Date.now(),lastActivityAt:Date.now()}));
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const stock=[{product:'panettone',total_units:6,min_price_cents:2000,inventory_adjustment_units:0},{product:'candela',total_units:10,min_price_cents:500,inventory_adjustment_units:0}];
  const sales=[{id:'p',product:'panettone',quantity:4,amount_cents:8000,volunteer:'Luca',sale_date:'2026-12-30',account:'cash',movement_id:'m'}];
  const adjustments=[];
  let writes=0,unexpectedWrites=0;
  await page.route('**/api/**',async route=>{
   const request=route.request(),url=new URL(request.url());let body={items:[]};
   if(url.pathname.endsWith('/me'))body={user:{id:'test',name:'Tesoriere',role:'accountant'}};
   else if(url.pathname.endsWith('/fundraising')){
    if(request.method()==='POST'){
     writes++;const input=request.postDataJSON();
     assert.equal(input.action,'reconcile_stock');assert.equal(input.product,'panettone');assert.equal(input.expected_available,2);assert.equal(input.counted,0);assert.equal(input.confirm,true);
     assert.equal(input.reason,'Conteggio fisico confermato');
     stock[0].inventory_adjustment_units=-2;
     adjustments.push({id:input.id,product:'panettone',before_units:2,counted_units:0,delta_units:-2,reason:input.reason,created_at:'2026-12-30T10:00:00Z'});
     body={ok:true,id:input.id};
    }else body={stock,sales,adjustments};
   } else if(request.method()!=='GET') unexpectedWrites++;
   await route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto(base+'/admin');
  if(width<600)await page.getByRole('button',{name:'Menu sezioni'}).click();
  await page.getByRole('button',{name:'Raccolte fondi',exact:true}).click();
  await page.getByText('Panettoni disponibili',{exact:true}).waitFor();
  await page.getByText('Rettifica inventariale (senza incasso)',{exact:true}).click();
  await page.getByLabel('Giacenza fisica contata').fill('0');
  await page.getByLabel('Motivazione',{exact:true}).fill('Conteggio fisico confermato');
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Registra rettifica',exact:true}).click();
  await page.getByText('Rettifica inventariale registrata, nessun incasso modificato.',{exact:true}).waitFor();
  await page.getByText('0 / 6',{exact:true}).waitFor();
  await page.getByText('Conteggio fisico confermato',{exact:true}).waitFor();
  assert.equal(writes,1);assert.equal(unexpectedWrites,0);
  assert.equal(await page.getByRole('button',{name:'Registra consegna e incasso',exact:true}).isDisabled(),true);
  assert.deepEqual(errors,[]);
  console.log('OK '+width+'px: rettifica a zero, storico separato, nessun incasso');
  await context.close();
 }
} finally {if(browser)await browser.close();server.kill();}
