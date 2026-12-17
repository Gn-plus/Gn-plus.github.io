import { createClient } from '@supabase/supabase-js';
const B='http://127.0.0.1:8124'; const key=/key:"([^"]+)/.exec(await (await fetch(B+'/config.js')).text())[1];
const sql=async q=>(await fetch(B+'/_test/sql?q='+encodeURIComponent(q))).json();
let n=0,bad=0; const ok=(w,c,m='')=>{n++; if(!c){bad++;console.log('FAIL',w,JSON.stringify(m).slice(0,300))}};
const fn=async(b,t)=>{const r=await fetch(B+'/functions/v1/accounts',{method:'POST',headers:{apikey:key,'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});return {s:r.status,...await r.json()}};
const login=async(phone,password)=>{const c=createClient(B,key,{auth:{persistSession:false}});const r=await c.auth.signInWithPassword({email:phone+'@gnplus.invalid',password});return {c,err:r.error?.code,t:r.data?.session?.access_token}};
// the first office account, exactly as it will be made on the real database
await sql("insert into people(kind,name,phone) values ('admin','محمود الأسواني','01092444750')");
const code='0123456789abcdef0123456789abcdef'; await sql(`insert into invites select id, encode(sha256(convert_to('${code}','UTF8')),'hex'), now()+interval '7 days' from people`);
ok('hello',(await fn({do:'hello',code})).name==='محمود الأسواني'); ok('wrong link',(await fn({do:'hello',code:'f'.repeat(32)})).error==='link'); ok('short password',(await fn({do:'claim',code,password:'123'})).error==='password');
ok('claim',(await fn({do:'claim',code,password:'boss-pass-1'})).phone==='201092444750'); ok('link works once',(await fn({do:'claim',code,password:'other-pass'})).error==='link');
const boss=await login('201092444750','boss-pass-1'); ok('boss signs in',!!boss.t); ok('boss role',(await boss.c.rpc('whoami')).data.role==='admin');
ok('join',(await fn({do:'join',kind:'student',name:' سارة  عادل ',phone:'٠١٠٠٠٠٠٠٠٠١',password:'sara-pass-1'})).ok); ok('join twice',(await fn({do:'join',name:'سارة',phone:'+201000000001',password:'sara-pass-2'})).error==='waiting');
ok('join as office is not possible',(await fn({do:'join',kind:'admin',name:'x y',phone:'01000000005',password:'12345678'})).ok && (await sql("select kind from requests where phone='201000000005'"))[0].kind==='student');
ok('robot',(await fn({do:'join',name:'bot',phone:'01000000006',password:'12345678',site:'x'})).ok && (await sql("select count(*)::int c from requests where phone='201000000006'"))[0].c===0);
const sara=await login('201000000001','sara-pass-1'); ok('waiting role',(await sara.c.rpc('whoami')).data.role==='waiting'); ok('waiting sees nothing',!!(await sara.c.rpc('home')).error);
const all=(await boss.c.rpc('admin_all')).data; ok('two requests',all.requests.length===2); const rq=all.requests.find(r=>r.phone==='201000000001').id, rq2=all.requests.find(r=>r.phone==='201000000005').id;
ok('student cannot call office actions',(await fn({do:'remove',request:rq2},sara.t)).error==='not-allowed'); ok('stranger cannot',(await fn({do:'remove',request:rq2})).error==='not-allowed');
ok('refuse a request',(await fn({do:'remove',request:rq2},boss.t)).ok && (await sql("select count(*)::int c from requests"))[0].c===1 && (await login('201000000005','12345678')).err==='invalid_credentials');
const pid=(await boss.c.rpc('approve',{request:rq,as_kind:'student'})).data; ok('approve',(await sara.c.rpc('whoami')).data.role==='student');
ok('number in use',(await fn({do:'join',name:'حد تاني',phone:'01000000001',password:'12345678'})).error==='has-account');
// forgotten password
const c2=(await boss.c.rpc('make_invite',{person:pid})).data; ok('reset link says so',(await fn({do:'hello',code:c2})).again===true); ok('reset',(await fn({do:'claim',code:c2,password:'new-pass-99'})).phone==='201000000001'); ok('old password is dead',(await login('201000000001','sara-pass-1')).err==='invalid_credentials'); ok('new one works',!!(await login('201000000001','new-pass-99')).t);
// the number changes
await boss.c.from('people').update({phone:'01000000044'}).eq('id',pid); ok('sync number',(await fn({do:'phone',person:pid},boss.t)).ok); ok('signs in with the new number',!!(await login('201000000044','new-pass-99')).t);
// invited while waiting
await fn({do:'join',name:'عمر طارق',phone:'01000000007',password:'omar-pass-1'}); const o=(await boss.c.from('people').insert({name:'عمر',phone:'01000000007'}).select().single()).data; const c3=(await boss.c.rpc('make_invite',{person:o.id})).data; ok('invite wins over the waiting request',(await fn({do:'claim',code:c3,password:'omar-pass-2'})).phone==='201000000007' && (await sql('select count(*)::int c from requests'))[0].c===0 && !!(await login('201000000007','omar-pass-2')).t);
ok('not himself',(await fn({do:'remove',person:all.people[0].id},boss.t)).error==='self'); ok('take a login away',(await fn({do:'remove',person:o.id},boss.t)).ok && (await login('201000000007','omar-pass-2')).err==='invalid_credentials'); ok('the record stays',(await sql("select user_id from people where phone='201000000007'"))[0].user_id===null);
// somebody made a login behind our back with a number that is not his
await sql("insert into auth.users(email,pass) values ('201000000070@gnplus.invalid','thief-pass'),('201000000071@gnplus.invalid','thief-pass')"); const old=(await sql("select id from auth.users where email like '201000000070%'"))[0].id;
ok('the real owner can still sign up',(await fn({do:'join',name:'صاحب الرقم',phone:'01000000070',password:'owner-pass'})).ok && (await login('201000000070','thief-pass')).err==='invalid_credentials' && !!(await login('201000000070','owner-pass')).t); ok('and gets a login of his own',(await sql("select id from auth.users where email like '201000000070%'"))[0].id!==old);
await boss.c.from('people').update({phone:'01000000071'}).eq('id',pid); ok('a number can move onto it as well',(await fn({do:'phone',person:pid},boss.t)).ok && !!(await login('201000000071','new-pass-99')).t);
ok('nonsense',(await fn({do:'constructor'})).error==='do' && (await fn({do:'__proto__'})).error==='do');
console.log(`${n-bad} of ${n} account checks passed`); process.exit(bad?1:0);
