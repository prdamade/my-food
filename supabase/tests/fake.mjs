// Local stand-in for Supabase and Claude. Real Postgres rules (PGlite), real function code, fake AI replies.
import { PGlite } from '@electric-sql/pglite'
import http from 'node:http'; import fs from 'node:fs'; import crypto from 'node:crypto'
import Anthropic from '@anthropic-ai/sdk'; import { createClient } from '@supabase/supabase-js'
import { analyzeMeal } from '../functions/analyze-meal/core.ts'
export const state = { reply: null, delay: 0, claudeRequests: [], cap: 2 }
const item = (name, amount, unit, calories, p, c, f, confidence='high') => ({ name, amount, unit, calories, protein_g: p, carbs_g: c, fat_g: f, confidence })
export const GOOD = { is_food: true, name: 'Chicken rice bowl', items: [item('Grilled chicken',150,'g',248,46,0,5.4), item('White rice',200,'g',260,5.4,56,0.6,'medium'), item('Olive oil',1,'tbsp',119,0,0,13.5,'low')] }
export async function start(schema, port) {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security;
  create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $$;
  grant usage on schema auth,storage,public to authenticated,anon,service_role; grant all on storage.objects to authenticated,service_role;`)
  await db.exec(fs.readFileSync(schema, 'utf8'))
  await db.exec('grant all on all tables in schema public to service_role')
  const users = new Map(), files = new Map(); let lock = Promise.resolve()
  const run = (who, sql, args=[]) => (lock = lock.catch(()=>{}).then(async () => {
    await db.exec(who === 'service' ? `set role service_role; set app.uid=''` : who ? `set role authenticated; set app.uid='${who}'` : `set role anon; set app.uid=''`)
    try { return (await db.query(sql, args)).rows } finally { await db.exec('reset role') }
  }))
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  const token = u => `${b64({alg:'HS256',typ:'JWT'})}.${b64({sub:u.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated'})}.c2ln`
  const pub = u => ({ id:u.id, aud:'authenticated', role:'authenticated', email:u.email, user_metadata:u.meta, app_metadata:{}, created_at:new Date().toISOString() })
  const sess = u => ({ access_token: token(u), token_type:'bearer', expires_in:3600, expires_at:Math.floor(Date.now()/1000)+3600, refresh_token:u.id, user:pub(u) })
  const q = s => '"' + s.replace(/"/g,'""') + '"'
  const server = http.createServer(async (req, res) => {
    const chunks=[]; for await (const c of req) chunks.push(c); const raw=Buffer.concat(chunks)
    const url=new URL(req.url,'http://x'), p=url.pathname
    const send=(s,b,h={})=>{res.writeHead(s,{'access-control-allow-origin':'*','access-control-allow-headers':'*, authorization, apikey, content-type, prefer, x-client-info, x-upsert, accept-profile, content-profile, x-supabase-api-version, cache-control','access-control-allow-methods':'*, PUT, PATCH, DELETE','content-type':'application/json',...h});res.end(Buffer.isBuffer(b)?b:b===undefined?'':JSON.stringify(b))}
    if(req.method==='OPTIONS')return send(200)
    const body=()=>JSON.parse(raw.toString()||'null'); const auth=(req.headers.authorization||'').replace('Bearer ','')
    let who=null; if(auth==='service-key-for-local-tests')who='service'; else try{who=JSON.parse(Buffer.from(auth.split('.')[1],'base64url')).sub}catch{}
    const user=users.get(who)
    try{
      if(p==='/v1/messages'){ const b=body(); state.claudeRequests.push(b); await new Promise(r=>setTimeout(r,state.delay)); const r=state.reply??GOOD
        if(r.http)return send(r.http,{type:'error',error:{type:r.type,message:r.message}})
        return send(200,{id:'msg_1',type:'message',role:'assistant',model:r.model??b.model,stop_reason:r.stop??'end_turn',stop_sequence:null,content:r.stop==='refusal'?[]:[{type:'text',text:r.text??JSON.stringify(r)}],usage:{input_tokens:3000,output_tokens:1500}}) }
      if(p==='/auth/v1/settings')return send(200,{})
      if(p==='/auth/v1/signup'){const b=body(); if([...users.values()].some(u=>u.email===b.email))return send(422,{code:'user_already_exists',error_code:'user_already_exists',msg:'exists'}); const u={id:crypto.randomUUID(),email:b.email,password:b.password,meta:{}};users.set(u.id,u);await db.query('insert into auth.users values($1)',[u.id]);return send(200,sess(u))}
      if(p==='/auth/v1/token'){const b=body(); const u=b.refresh_token?users.get(b.refresh_token):[...users.values()].find(u=>u.email===b.email&&u.password===b.password); return u?send(200,sess(u)):send(400,{code:'invalid_credentials',error_code:'invalid_credentials',msg:'bad'})}
      if(p==='/auth/v1/user'){ if(!user)return send(401,{}); if(req.method==='PUT')Object.assign(user.meta,body().data); return send(200,pub(user))}
      if(p==='/auth/v1/logout')return send(204)
      if(p.startsWith('/functions/v1/analyze-meal')){ if(!user)return send(401,{error:'signed_out'})
        const r=await analyzeMeal({db:createClient(`http://127.0.0.1:${port}`,'service-key-for-local-tests',{auth:{persistSession:false,autoRefreshToken:false}}),claude:new Anthropic({apiKey:'test',baseURL:`http://127.0.0.1:${port}`,maxRetries:0}),user:{id:who,consented:!!user.meta.ai_consent_at},capUsd:state.cap},body()); return send(r.status,r.body)}
      let m
      if((m=p.match(/^\/storage\/v1\/object\/sign\/photos\/(.+)/))){ if(req.method==='POST')return files.has(m[1])&&m[1].startsWith(who+'/')?send(200,{signedURL:`/object/sign/photos/${m[1]}?token=t`}):send(400,{message:'missing'}); return send(200,files.get(m[1]),{'content-type':'image/jpeg'})}
      if(p==='/storage/v1/object/photos'&&req.method==='DELETE'){for(const f of body().prefixes)if(f.startsWith(who+'/'))files.delete(f);return send(200,[])}
      if((m=p.match(/^\/storage\/v1\/object\/(?:authenticated\/)?photos\/(.+)/))){ if(req.method==='GET')return who==='service'&&files.has(m[1])?send(200,files.get(m[1]),{'content-type':'image/jpeg'}):send(404,{message:'missing'})
        await run(who,`insert into storage.objects(bucket_id,name) values('photos',$1)`,[m[1]]); files.set(m[1],raw); return send(200,{Key:m[1],Id:'1'})}
      if((m=p.match(/^\/rest\/v1\/(\w+)$/))){ const t='public.'+q(m[1]); const args=[],where=[]
        for(const[k,v]of url.searchParams){ if(['select','order','limit','on_conflict','columns'].includes(k))continue; const i=v.indexOf('.'),op=v.slice(0,i),val=v.slice(i+1)
          if(op==='in'){args.push(val.slice(1,-1).split(',').map(s=>s.replace(/^"|"$/g,'')));where.push(`${q(k)}::text=any($${args.length})`)}
          else{args.push(val);where.push(`${q(k)}${{eq:'=',gte:'>=',lte:'<='}[op]}$${args.length}`)} }
        const w=where.length?' where '+where.join(' and '):''
        if(req.method==='GET'){ const o=(url.searchParams.get('order')||'').split(',').filter(Boolean).map(s=>{const[a,d]=s.split('.');return q(a)+(d==='desc'?' desc':'')}).join(','); const cols=url.searchParams.get('select').split(',').map(q).join(',')
          const rows=await run(who,`select coalesce(json_agg(x),'[]') j from (select ${cols} from ${t}${w}${o?' order by '+o:''}${url.searchParams.get('limit')?' limit '+Number(url.searchParams.get('limit')):''}) x`,args); return send(200,rows[0].j)}
        if(req.method==='POST'){ const rows=[].concat(body()); const cols=[...new Set(rows.flatMap(Object.keys))]; const conf=(url.searchParams.get('on_conflict')||'id').split(',').map(q)
          const up=(req.headers.prefer||'').includes('merge-duplicates')?` on conflict(${conf}) do update set ${cols.map(c=>`${q(c)}=excluded.${q(c)}`)}`:''
          await run(who,`insert into ${t}(${cols.map(q)}) select ${cols.map(q)} from json_populate_recordset(null::${t},$1::json)${up}`,[JSON.stringify(rows)]); return send(201)}
        if(req.method==='PATCH'){ const b=body(); const n=args.length; const cols=Object.keys(b); await run(who,`update ${t} set ${cols.map(c=>`${q(c)}=(select ${q(c)} from json_populate_record(null::${t},$${n+1}::json))`)}${w}`,[...args,JSON.stringify(b)]); return send(204)}
        if(req.method==='DELETE'){await run(who,`delete from ${t}${w}`,args);return send(204)} }
      send(404,{message:'no route '+p})
    }catch(e){send(e.code==='23505'?409:400,{code:e.code,message:e.message})}
  })
  await new Promise(r=>server.listen(port,'127.0.0.1',r)); return { server, users, files, sql:(s,a)=>run('service',s,a) }
}
if(process.argv[2]==='serve'){ state.delay=2500; await start(process.argv[3],54399); console.log('fake backend on 54399') }
