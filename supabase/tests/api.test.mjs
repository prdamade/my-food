import { start, state, GOOD } from './fake.mjs'; import { createClient } from '@supabase/supabase-js'
import crypto from 'node:crypto'; import assert from 'node:assert/strict'; import { test, after } from 'node:test'
const PORT=54398; const s=await start(new URL('../migrations/20261224000000_init.sql',import.meta.url),PORT); after(()=>s.server.close())
const mk=async e=>{const c=createClient(`http://127.0.0.1:${PORT}`,'sb_publishable_localtest',{auth:{persistSession:false,autoRefreshToken:false}});const{data,error}=await c.auth.signUp({email:e,password:'local-test-pw'});assert.equal(error,null);return{c,id:data.user.id}}
const a=await mk('a@example.test'), b=await mk('b@example.test')
const consent=x=>x.c.auth.updateUser({data:{ai_consent_at:new Date().toISOString()}})
const meal=async(x,o={})=>{const id=crypto.randomUUID(),path=o.path??`${x.id}/${id}.jpg`;if(!o.path){const u=await x.c.storage.from('photos').upload(path,new Uint8Array([255,216,1,2]),{contentType:'image/jpeg'});assert.equal(u.error,null)}
  const r=await x.c.from('meals').insert({id,user_id:x.id,local_date:'2026-12-24',name:'New meal',source:'photo',status:'analysing',photo_path:path});assert.equal(r.error,null);return id}
const scan=async(x,id,rid=crypto.randomUUID())=>{const{data,error}=await x.c.functions.invoke('analyze-meal',{body:{meal_id:id,request_id:rid}});return error?{status:error.context.status,...await error.context.json()}:data}
const row=async id=>(await s.sql('select * from public.meals where id=$1',[id]))[0]
test('no consent: nothing is sent to Claude',async()=>{const id=await meal(a);assert.equal((await scan(a,id)).error,'no_consent');assert.equal(state.claudeRequests.length,0);assert.equal((await row(id)).status,'failed')})
test('a scan becomes a draft with items and totals',async()=>{await consent(a);await consent(b);const id=await meal(a);assert.deepEqual(await scan(a,id),{ok:true});const m=await row(id);assert.equal(m.status,'draft');assert.equal(m.calories,627);assert.equal(Number(m.protein_g),51.4)
  const items=(await a.c.from('meal_items').select('name,confidence').eq('meal_id',id)).data;assert.equal(items.length,3)
  const r=state.claudeRequests.at(-1);assert.equal(r.model,'claude-opus-5-6');assert.equal(r.fallbacks,'default');assert.equal(r.output_config.format.type,'json_schema');assert.equal(r.thinking,undefined)
  const call=(await s.sql("select * from public.ai_calls where outcome='ok'"))[0];assert.equal(Number(call.cost_microusd),42000)})
test('repeating a finished scan does not call Claude again',async()=>{const id=await meal(a);await scan(a,id);const n=state.claudeRequests.length;await scan(a,id);assert.equal(state.claudeRequests.length,n)})
test('same request id twice is billed once',async()=>{const id=await meal(a),rid=crypto.randomUUID();state.delay=200;const n=state.claudeRequests.length;const r=await Promise.all([scan(a,id,rid),scan(a,id,rid)]);state.delay=0;assert.equal(state.claudeRequests.length,n+1);assert.ok(r.some(x=>x.error==='in_progress'));assert.equal((await row(id)).status,'draft')})
test('someone else’s meal is not reachable',async()=>{const id=await meal(a);assert.equal((await scan(b,id)).status,404);assert.equal((await row(id)).status,'analysing')})
test('someone else’s photo is not readable through a meal',async()=>{const mine=await meal(a);const path=(await row(mine)).photo_path;const id=await meal(b,{path});const n=state.claudeRequests.length;assert.equal((await scan(b,id)).error,'no_photo');assert.equal(state.claudeRequests.length,n)})
const bad=(name,reply,code)=>test(name,async()=>{const id=await meal(a);state.reply=reply;const r=await scan(a,id);state.reply=null;assert.equal(r.error,code);const m=await row(id);assert.equal(m.status,'failed');assert.equal(m.error_code,code);assert.equal((await s.sql('select count(*)::int n from public.meal_items where meal_id=$1',[id]))[0].n,0)
  assert.deepEqual(await scan(a,id),{ok:true},'retry works');assert.equal((await row(id)).status,'draft')})
bad('not food',{is_food:false,name:'',items:[]},'not_food')
bad('absurd calories',{...GOOD,items:[{...GOOD.items[0],calories:27000000}]},'bad_numbers')
bad('negative macro',{...GOOD,items:[{...GOOD.items[0],fat_g:-5}]},'bad_numbers')
bad('refusal',{stop:'refusal'},'refused')
bad('cut-off reply',{stop:'max_tokens',text:'{"is_f'},'unreadable_reply')
bad('schema failure stop',{stop:'schema_enforcement_failed',text:'{}'},'unreadable_reply')
bad('broken JSON',{text:'{oops'},'unreadable_reply')
bad('bad API key',{http:401,type:'authentication_error',message:'invalid x-api-key'},'not_set_up')
bad('no credit',{http:400,type:'invalid_request_error',message:'Your credit balance is too low to access the Anthropic API.'},'no_credit')
bad('overloaded',{http:529,type:'overloaded_error',message:'Overloaded'},'busy')
test('calories that disagree with macros are marked low confidence',async()=>{const id=await meal(a);state.reply={...GOOD,items:[{...GOOD.items[0],calories:700}]};await scan(a,id);state.reply=null;assert.equal((await s.sql('select confidence from public.meal_items where meal_id=$1',[id]))[0].confidence,'low')})
test('a slow scan does not overwrite a saved meal',async()=>{const id=await meal(a);state.delay=300;const p=scan(a,id);await new Promise(r=>setTimeout(r,120));await a.c.from('meals').update({status:'saved',name:'Mine',calories:1}).eq('id',id);await p;state.delay=0;const m=await row(id);assert.equal(m.status,'saved');assert.equal(m.name,'Mine')})
test('daily cap stops new calls',async()=>{state.cap=0.04;const id=await meal(a);const n=state.claudeRequests.length;assert.equal((await scan(a,id)).error,'daily_cap');assert.equal(state.claudeRequests.length,n);state.cap=2})
test('junk input',async()=>{assert.equal((await scan(a,'x')).status,400)})
