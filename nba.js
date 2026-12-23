(function(){
'use strict';
/* ===== NBA · Radar de patrones (ESPN temporada actual + The Odds API) ===== */
const NE='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/',NW='https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/',NO='https://api.the-odds-api.com/v4/sports/basketball_nba/';
async function nbFetchESPN(url,options){let err='';try{const r=await fetch(url,options);if(r.ok)return r;err='HTTP '+r.status}catch(e){err=e&&e.message||'fallo de red'}for(const make of [u=>'https://api.allorigins.win/raw?url='+encodeURIComponent(u),u=>'https://corsproxy.io/?url='+encodeURIComponent(u)]){try{const r=await fetch(make(url),options);if(r.ok)return r;err+='; proxy HTTP '+r.status}catch(e){err+='; proxy '+(e&&e.message||'fallo de red')}}throw new Error('ESPN no respondió ('+err+').')}
const NC=Object.assign({alt:false,lp:false,keys:'',games:3,per:8,day:0,news:'',sgo:'',bdl:'',apisports:''},LS('nbcfg',{}));
const NB={g:[],od:null,sel:{},ln:{},reg:{},picks:LS('nbapicks',[]),ki:0,tab:'all'};
const nz=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/[^a-z ]/g,'').replace(/\s+/g,' ').trim();
const Phi=x=>{const t=1/(1+.2316419*Math.abs(x)),p=.3989423*Math.exp(-x*x/2)*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>0?1-p:p};
const nbj=async u=>{const r=await nbFetchESPN(u);return r.json()};
async function pool(a,n,f){const o=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<a.length){const k=i++;try{o[k]=await f(a[k],k)}catch(e){o[k]=null}}}));return o}
function nbCdf(k,m,v){if(k<0)return 0;if(v<=m*1.02){let t=Math.exp(-m),s=t;for(let i=1;i<=k;i++){t*=m/i;s+=t}return Math.min(1,s)}const r=m*m/(v-m),p=r/(r+m);let t=Math.pow(p,r),s=t;for(let i=1;i<=k;i++){t*=(i-1+r)/i*(1-p);s+=t}return Math.min(1,s)}
const seasonEnd=()=>{const d=new Date();return d.getMonth()>=8?d.getFullYear()+1:d.getFullYear()};
// El plan gratuito de API-Sports limita NBA a temporadas históricas (2022–2024).
const apiSportsFreeSeason=()=>2024;

// ---- Fuente alternativa real para estadísticas de jugadores: API-NBA (API-Sports) ----
const AN='https://v2.nba.api-sports.io';
async function nbaApi(path){
  const key=String(NC.apisports||'').trim();if(!key)throw new Error('falta la llave API-NBA en Ajustes → Fuentes y ajustes de NBA');
  const r=await fetch(AN+path,{headers:{'x-apisports-key':key}});
  if(!r.ok)throw new Error('API-NBA HTTP '+r.status);
  const j=await r.json();if(j.errors&&Object.keys(j.errors).length)throw new Error(JSON.stringify(j.errors));
  return j.response||[];
}
async function nbaApiTeams(){
  const season=String(apiSportsFreeSeason()),C=LS('nba_api_teams_v2',null);
  if(C&&C.season===season&&Date.now()-C.t<7*864e5&&Array.isArray(C.v))return C.v;
  const v=await nbaApi('/teams?league=standard&season='+season);
  if(!v.length)throw new Error('API-NBA no devolvió equipos para la temporada '+season);
  SV('nba_api_teams_v2',{t:Date.now(),season,v});return v;
}
function nbaApiTeamMatch(teams,ab){
  const aliases={GSW:['GS','GSW','GOLDEN STATE'],NYK:['NY','NYK','NEW YORK'],NOP:['NO','NOP','NEW ORLEANS'],SAS:['SA','SAS','SAN ANTONIO'],UTA:['UTAH','UTA'],PHX:['PHO','PHX','PHOENIX'],BKN:['BKN','BROOKLYN'],LAC:['LAC','LA CLIPPERS'],LAL:['LAL','LA LAKERS'],CHA:['CHA','CHARLOTTE']};
  const want=aliases[ab]||[ab];
  return teams.find(t=>want.includes(String(t.code||t.abbreviation||'').toUpperCase()))||teams.find(t=>want.some(x=>nz(t.name||'').includes(nz(x))||nz(t.nickname||'').includes(nz(x))))||null;
}
async function nbaApiTeamPlayers(ab){
  const season=String(apiSportsFreeSeason()),cacheKey='nba_api_teamstats_v2',C=LS(cacheKey,{}),ck=season+'_'+ab;
  if(C[ck]&&Date.now()-C[ck].t<6*36e5)return C[ck].v;
  const teams=await nbaApiTeams(),team=nbaApiTeamMatch(teams,ab);
  if(!team)throw new Error('API-NBA no encontró equipo '+ab);
  // Al inicio de temporada actual puede haber 0-2 partidos: mezcla temporada actual y anterior.
  const [cur,prev]=await Promise.all([
    nbaApi('/players/statistics?team='+team.id+'&season='+season).catch(()=>[]),
    nbaApi('/players/statistics?team='+team.id+'&season='+(+season-1)).catch(()=>[])
  ]);
  const raw=cur.map(x=>({...x,_currentSeason:true})).concat(prev.map(x=>({...x,_currentSeason:false})));
  const by={};
  for(const x of raw){
    const p=x.player||{},g=x.game||{},n=p.name||[p.firstname,p.lastname].filter(Boolean).join(' ')||x.player_name||'';
    if(!n)continue;
    const id=String(p.id||x.player_id||nz(n));
    const mins=x.min??x.minutes??x.played??0;
    let min=0;if(typeof mins==='number')min=mins;else {const mm=String(mins).match(/(\d+)(?::(\d+))?/);if(mm)min=+mm[1]+(+mm[2]||0)/60;}
    const num=(...vals)=>{for(const v of vals){const z=Number(v);if(v!==null&&v!==''&&Number.isFinite(z))return z}return 0};
    const date=String(g.date||g.date_start||g.datetime||x.date||'').slice(0,10);
    const row={d:date,id:String(g.id||g.game_id||date),r:[min,num(x.points,x.pts),num(x.totReb,x.total_rebounds,x.rebounds,x.reb),num(x.assists,x.ast),num(x.tpm,x.three_points_made,x.three_pointers_made,x.threes),x._currentSeason?1:0]};
    if(!by[id])by[id]={id,n,pos:p.pos||p.position||'',g:[]};by[id].g.push(row);
  }
  const out=Object.values(by).map(p=>({...p,g:p.g.filter(x=>x.r[0]>0||x.r.slice(1,5).some(v=>v>0)).sort((a,b)=>b.d.localeCompare(a.d)).filter((x,i,a)=>i===a.findIndex(y=>y.id===x.id)).slice(0,15).map(x=>x.r.concat(x.d))})).filter(p=>p.g.length>=3);
  C[ck]={t:Date.now(),v:out};for(const k of Object.keys(C))if(Date.now()-C[k].t>3*864e5)delete C[k];SV(cacheKey,C);return out;
}

// ---- Estadísticas de jugadores (ESPN gamelog), cache compacto ----
function parseGL(j){
  if(!j||typeof j!=='object')return [];
  // ESPN manda dos listas paralelas: labels (MIN, REB, 3PT, PTS…) y names (minutes, totalRebounds, threePointFieldGoalsMade-…, points).
  // Antes solo se miraba names y «totalRebounds»/«threePoint…» no coincidían: los rebotes y los triples se leían como 0 (PRA salía como PTS+AST).
  const L1=Array.isArray(j.labels)?j.labels:[],L2=Array.isArray(j.names)?j.names:[];
  const ix=(...names)=>{for(const arr of [L1,L2])for(const n of names){const i=arr.findIndex(x=>String(x).toUpperCase().replace(/\s/g,'')===n);if(i>=0)return i}return -1};
  const iM=ix('MIN','MINUTES'),iP=ix('PTS','POINTS'),iR=ix('REB','REBOUNDS','TOTALREBOUNDS','TOTREB'),iA=ix('AST','ASSISTS'),i3=ix('3PT','3PM','3P','THREEPOINTFIELDGOALSMADE-THREEPOINTFIELDGOALSATTEMPTED','THREEPOINTFIELDGOALSMADE');
  const ev=j.events||{},out=[];
  const pushEvent=(e,st)=>{
    if(!e)return;
    const eid=String(e.eventId||e.id||e.gameId||''),meta=ev[eid]||ev[Number(eid)]||{};
    let date=e.gameDate||e.date||e.game_date||meta.gameDate||meta.date||meta.startDate||'';
    if(!date&&typeof meta==='string')date=meta;
    date=String(date||'').slice(0,10);
    const stats=e.stats||e.statistics||[];
    const get=(i,...keys)=>{
      let v=i>=0&&Array.isArray(stats)?stats[i]:undefined;
      if(v==null&&!Array.isArray(stats)&&stats&&typeof stats==='object'){for(const k of keys)if(stats[k]!=null){v=stats[k];break}}
      if(v==null&&Array.isArray(stats)){for(const x of stats)if(x&&typeof x==='object'&&keys.includes(String(x.name||x.label||x.abbreviation||'').toUpperCase())){v=x.value??x.displayValue;break}}
      return v;
    };
    const min=get(iM,'MIN','MINUTES'),pts=get(iP,'PTS','POINTS'),reb=get(iR,'REB','REBOUNDS'),ast=get(iA,'AST','ASSISTS'),threes=get(i3,'3PT','3PM','3P');
    const minutes=parseFloat(String(min??'0').replace(':','.'))||0;
    const number=v=>{const n=parseFloat(String(v??'0').replace(',','.'));return Number.isFinite(n)?n:0};
    const made=String(threes??'0').match(/^\s*(\d+)/);
    out.push({d:date,r:[minutes,iP<0?null:number(pts),iR<0?null:number(reb),iA<0?null:number(ast),i3<0?null:(made?+made[1]:number(threes))]});   // columna no encontrada = null (no 0): ese dato no se usa
  };
  const types=Array.isArray(j.seasonTypes)?j.seasonTypes:[];
  for(const st of types){
    const title=String(st.displayName||st.name||'');
    if(title&&!/regular|season|career/i.test(title))continue;
    for(const c of st.categories||[]){
      for(const e of c.events||[])pushEvent(e,st);
    }
  }
  // Algunas respuestas ESPN cambian el anidamiento: intenta leer categorías/eventos raíz.
  if(!out.length){
    const cats=j.categories||j.events||[];
    if(Array.isArray(cats))for(const c of cats)for(const e of (c.events||[]))pushEvent(e,c);
  }
  return out.filter(x=>x.r.some(v=>v>0));
}
async function glog(id){
  const C=LS('nba_gl_v3',{}),c=C[id];if(c&&Date.now()-c.t<6*36e5&&c.g&&c.g.length)return c.g;
  const se=seasonEnd(),cut=(se-1)+'-10-01';let all=[];
  try{all=parseGL(await nbj(NW+'athletes/'+id+'/gamelog'))}catch{}
  if(all.filter(x=>x.d>=cut).length<10){
    for(const url of [NW+'athletes/'+id+'/gamelog?season='+(se-1),NW+'athletes/'+id+'/gamelog?season='+(se-1)+'&seasontype=2']){
      try{const extra=parseGL(await nbj(url));all=all.concat(extra);if(all.filter(x=>x.d>=cut).length>=10)break}catch{}
    }
  }
  const seen=new Set(),g=all.filter(x=>x.d&&!seen.has(x.d)&&seen.add(x.d)).sort((a,b)=>b.d.localeCompare(a.d)).slice(0,15).map(x=>x.r.concat(x.d>=cut?1:0));
  const C2=LS('nba_gl_v3',{});C2[id]={t:Date.now(),g};for(const k in C2)if(Date.now()-C2[k].t>36e5*36)delete C2[k];SV('nba_gl_v3',C2);return g
}
const STX={pts:['PTS',1],reb:['REB',2],ast:['AST',3],tp:['3PM',4],pra:['PRA',0]};
const val=(r,s)=>{if(s==='pra')return(r[1]==null||r[2]==null||r[3]==null)?null:r[1]+r[2]+r[3];const v=r[STX[s][1]];return v==null?null:v};
function proj(rows,s){let R=rows.filter(r=>r[0]>=8);
  // Un partido con muy pocos minutos (salió lesionado, faltas, o jugó en un blowout al revés) baja la media aunque el jugador siga rindiendo normal:
  // se excluyen los que tienen menos del 70% de los minutos típicos (mediana) del jugador, si quedan al menos 5 partidos.
  {const ms=R.slice(0,12).map(r=>r[0]).sort((x,y)=>x-y),md=ms[ms.length>>1]||0,R2=R.filter(r=>r[0]>=.7*md);if(R2.length>=5)R=R2}
  const a=R.slice(0,12).map(r=>val(r,s)).filter(x=>x!=null);if(a.length<3)return null;let w=0,m=0;a.forEach((x,i)=>{const k=i<5?1.4:.6;m+=x*k;w+=k});m/=w;
  const mu=a.reduce((t,x)=>t+x,0)/a.length,v=a.reduce((t,x)=>t+(x-mu)**2,0)/Math.max(1,a.length-1);
  return{a,m,v:Math.max(v,m*1.05),med:[...a].sort((x,y)=>x-y)[a.length>>1],cur:rows.filter(r=>r[5]&&r[0]>=8).length}}
const shr=(p,cur)=>.5+(p-.5)*(NB.k||.75)*(cur>=5?1:.73);
const pOver=(P,L)=>shr(1-nbCdf(Math.floor(L),P.m,P.v),P.cur);
// Calibración con tu historial (210 picks): los «Más» prometían ~60% y acertaban ~45% en las dos mitades del periodo; los «Menos» estaban bien (−2 pts).
// Por eso el «Más» se recorta 10 puntos. Se revisa con una copia nueva cuando haya más picks resueltos.
// Peso del modelo en líneas alternativas (el resto es el mercado). Tu historial: «Más» alternativas de PTS 5/8 (62% vs 69% prometido), de REB 1/7 (14% vs 61%) → REB se apoya casi todo en el mercado.
// Peso del modelo en líneas principales (el resto es el mercado). Con 259 props resueltos el acierto real (53%) quedó más cerca de la probabilidad
// implícita de la cuota (56%) que de la del modelo (59%), y la «ventaja» declarada no se relacionó con el retorno: el mercado predice igual o mejor que el modelo.
const nbMW=()=>Math.min(.8,Math.max(.2,(NC.mw!=null&&NC.mw!==''?+NC.mw:50)/100)),nbME=()=>Math.max(0,(NC.me!=null&&NC.me!==''?+NC.me:3)/100);   // peso del modelo (%) y ventaja mínima (%), ajustables en Ajustes → NBA
const nbAW=st=>({pts:.4,ast:.4,tp:.4,reb:.15})[st]??.3;
function nbAnchorPA(o){   // media del modelo ajustada para coincidir con el mercado en la línea principal
  if(!o||!o.real||!o.ov||!o.un||!o.ov.q||!o.un.q)return null;
  const pf=(1/o.ov.q)/(1/o.ov.q+1/o.un.q),m0=o.P.m;let lo=m0*.4,hi=m0*2;
  for(let i=0;i<30;i++){const mm=(lo+hi)/2;if(pOver({...o.P,m:mm,v:o.P.v*mm/m0},o.L)<pf)lo=mm;else hi=mm}
  const mA=(lo+hi)/2;return{...o.P,m:mA,v:o.P.v*mA/m0}}
const NB_OVER_CUT=0.10,invPhi=p=>{let a=-6,b=6;for(let i=0;i<40;i++){const m=(a+b)/2;if(Phi(m)<p)a=m;else b=m}return(a+b)/2},DENS6=Math.exp(-Math.pow(invPhi(.6),2)/2);
// El sesgo del modelo pesa más cerca de la mediana: el recorte es de 10 pts con p≈60% y baja en líneas bajas (p alta), no es plano.
const pMas=p=>{const z=invPhi(Math.min(.97,Math.max(.03,p)));return Math.max(.05,p-NB_OVER_CUT*Math.exp(-z*z/2)/DENS6)};

// ---- Cuotas (The Odds API, gratis 500 créditos/mes; varias llaves con relevo) ----
async function nbo(path,params){const ks=NC.keys.split(/[\s,]+/).filter(Boolean);if(!ks.length)throw new Error('sin llave');
  for(;;){const r=await fetch(NO+path+'?'+new URLSearchParams({...params,apiKey:ks[NB.ki]||ks[0],oddsFormat:'decimal'}));
    const rem=r.headers&&r.headers.get?r.headers.get('x-requests-remaining'):null;if(rem!==null&&rem!==''&&!isNaN(+rem))NB.cred=+rem;   // créditos que le quedan a la llave en uso (si el navegador deja leer el dato)
    if(!r.ok){
      let code='',msg='';try{const j=await r.json();code=j.error_code||'';msg=j.message||''}catch{}
      if([401,429].includes(r.status)&&NB.ki<ks.length-1){NB.ki++;toast('Esa llave no sirvió ('+(code||r.status)+'): usando la siguiente');continue}
      const why=code==='OUT_OF_USAGE_CREDITS'?'se acabaron los créditos de esta llave: espera a que renueve el mes, o agrega otra llave en Ajustes NBA':code==='INVALID_KEY'?'la llave no es válida: revisa que esté completa y sin espacios':code==='EXCEEDED_FREQ_LIMIT'||r.status===429?'demasiadas peticiones seguidas: espera un minuto y vuelve a escanear':(msg||'error sin detalle');
      throw new Error('The Odds API '+r.status+' ('+why+')')}
    return r.json()}}
// Precio de referencia por cuota. Antes se tomaba el MEJOR precio entre todas las casas (cada lado por separado, de casas distintas): eso infla la «ventaja»
// porque casi nadie puede apostar a ese precio en todos los picks. Ahora: mediana de las casas en la línea más repetida (recomendado), una casa elegida
// (NC.bk) o el mejor precio (NC.bk='best', como antes). qb guarda siempre el mejor precio visto y nb cuántas casas la publican.
function bestOf(rows){const g={};for(const x of rows)(g[x.k]=g[x.k]||[]).push(x);const o={};
  for(const k in g){const c={};g[k].forEach(x=>c[x.p]=(c[x.p]||0)+1);const p=Object.keys(c).sort((a,b)=>c[b]-c[a])[0],at=g[k].filter(x=>String(x.p)===p),qs=at.map(x=>x.q).sort((a,b)=>a-b),
      med=qs.length%2?qs[(qs.length-1)/2]:(qs[qs.length/2-1]+qs[qs.length/2])/2,best=qs[qs.length-1],own=NC.bk&&NC.bk!=='med'&&NC.bk!=='best'?at.find(x=>x.b===NC.bk):null;
    o[k]={p:p==='undefined'?null:+p,q:NC.bk==='best'?best:own?own.q:+med.toFixed(3),qb:best,nb:qs.length}}return o}
const rowsOf=ev=>{const R=[];for(const b of ev.bookmakers||[])for(const m of b.markets||[])for(const o of m.outcomes||[])R.push({b:b.key,k:m.key+'|'+nz(o.description||o.name)+'|'+(o.description?o.name:'')+(/_alternate$/.test(m.key)?'@'+o.point:''),p:o.point,q:o.price});return R};
async function nbOdds(games){
  const ev=await nbo('odds',{regions:'us',markets:'h2h,spreads,totals'}),out={};
  const lt=s=>nz(s).split(' ').pop();for(const e of ev){const g=games.find(x=>lt(x.h.n)===lt(e.home_team)&&lt(x.a.n)===lt(e.away_team));if(g)out[g.id]={eid:e.id,o:bestOf(rowsOf(e))}}
  NB.perr=[];NB.pn=0;await pool(games.filter(g=>out[g.id]),2,async g=>{try{const j=await nbo('events/'+out[g.id].eid+'/odds',{regions:'us',markets:'player_points,player_rebounds,player_assists,player_threes,player_points_rebounds_assists'+(NC.alt?',player_points_alternate,player_rebounds_alternate,player_assists_alternate,player_threes_alternate':'')}),o=bestOf(rowsOf(j));if(Object.keys(o).length){NB.pn++;Object.assign(out[g.id].o,o)}else NB.perr.push(g.a.ab+'@'+g.h.ab+': sin props publicados todavía')}catch(e){NB.perr.push(g.a.ab+'@'+g.h.ab+': '+e.message)}});
  return out}

// ---- Modelo de partido (ritmo/anotación de los últimos juegos) ----
async function teamForm(id){const se=seasonEnd(),res=[];
  for(const q of ['','?season='+(se-1)]){try{const j=await nbj(NE+'teams/'+id+'/schedule'+q);for(const e of j.events||[]){const c=(e.competitions||[])[0];if(!c||!(c.status&&c.status.type&&c.status.type.completed))continue;if(e.seasonType&&+e.seasonType.type===1)continue;const me=c.competitors.find(x=>x.team.id==id),op=c.competitors.find(x=>x.team.id!=id),f=x=>+(x.score&&x.score.value!=null?x.score.value:x.score);if(f(me)>0)res.push({d:e.date,pf:f(me),pa:f(op)})}}catch{}if(res.length>=10)break}
  const a=res.sort((x,y)=>y.d.localeCompare(x.d)).slice(0,12);if(a.length<4)return null;return{pf:a.reduce((t,x)=>t+x.pf,0)/a.length,pa:a.reduce((t,x)=>t+x.pa,0)/a.length,n:a.length,dts:a.slice(0,5).map(x=>x.d)}}
// ---- Rival, ritmo y descanso (ESPN standings, gratis y sin llave) ----
async function nbRatings(force){
  const c=LS('nb_rt',null);if(!force&&c&&Date.now()-c.t<6*36e5)return c.v;
  const base='https://site.api.espn.com/apis/v2/sports/basketball/nba/standings';
  const read=async q=>{const r=await nbFetchESPN(base+q).catch(()=>null);if(!r)return null;const j=await r.json(),es=[],t={};
    const walk=x=>{if(x.standings&&x.standings.entries)es.push(...x.standings.entries);(x.children||[]).forEach(walk)};walk(j);
    for(const e of es){const st={};(e.stats||[]).forEach(q=>st[q.name]=q.value);
      const gp=+st.gamesPlayed||((+st.wins||0)+(+st.losses||0)),pf=st.avgPointsFor!=null?+st.avgPointsFor:+st.pointsFor/gp,pa=st.avgPointsAgainst!=null?+st.avgPointsAgainst:+st.pointsAgainst/gp;
      if(gp>0&&pf>80&&pa>80&&e.team)t[e.team.id]={gp,pf,pa}}
    return Object.keys(t).length>=20?t:null};
  const cur=await read('').catch(()=>null),prev=await read('?season='+(seasonEnd()-1)).catch(()=>null);
  if(!cur&&!prev)return null;
  // Al inicio de temporada pesa la anterior: la actual entra poco a poco (como si la anterior fueran 15 juegos).
  const t={};let S=0,N=0;
  for(const id of new Set([...Object.keys(cur||{}),...Object.keys(prev||{})])){
    const a=cur&&cur[id],b=prev&&prev[id],g0=a?a.gp:0,w=b?15:0,d=g0+w;if(!d)continue;
    const pf=((a?a.pf*g0:0)+(b?b.pf*w:0))/d,pa=((a?a.pa*g0:0)+(b?b.pa*w:0))/d;t[id]={gp:g0,pf,pa};S+=pf;N++}
  if(N<20)return null;
  const v={L:S/N,t};SV('nb_rt',{t:Date.now(),v});return v}
function nbRest(g,s){const f=s&&s.f;if(!f||!f.dts||!f.dts.length)return{b2b:false,n4:0,d:null};const t=Date.parse(g.date),h=(t-Date.parse(f.dts[0]))/36e5;
  return{b2b:h<30,n4:f.dts.filter(d=>(t-Date.parse(d))/36e5<100).length,d:h}}
const restPen=r=>r.b2b?1.8:(r.n4>=2?.8:0),restF=r=>r.b2b?.97:(r.n4>=2?.985:(r.d!=null&&r.d>=72?1.01:1));
function nbCtx(g,tm,s){const mine=tm===g.h.ab?g.h:g.a,opp=tm===g.h.ab?g.a:g.h,L=NB.rt&&NB.rt.L,r=nbRest(g,mine);let def=1,pace=1;
  if(L&&opp.r&&mine.r){def=1+(Math.max(.9,Math.min(1.1,opp.r.pa/L))-1)*.7;pace=Math.pow(Math.max(.96,Math.min(1.04,(opp.r.pf+opp.r.pa+mine.r.pf+mine.r.pa)/(4*L))),.5)}
  const d=Math.pow(def,({pts:1,pra:.7,ast:.5,tp:.5,reb:.2})[s]??.5);
  return{f:d*pace*restF(r),def:d,pace,rest:restF(r),r}}
// Riesgo de partido desigual: con márgenes grandes los titulares se sientan en el 4.º cuarto (los de rotación corta no). Ajuste suave: hasta −6% a quien juega 28+ min
// (la mitad entre 24 y 28), desde un margen esperado de 6 puntos (promedio del modelo y la línea de mercado si existe). Se mide con el margen guardado en cada pick.
function nbBlow(g,p){try{return nbBlow0(g,p)}catch{return 1}}
function nbBlow0(g,p){const m=gameModel(g);if(!m)return 1;const sp=g.ln&&g.ln.sp!=null&&!isNaN(+g.ln.sp)?Math.abs(+g.ln.sp):null,M=sp!=null?(Math.abs(m.mar)+sp)/2:Math.abs(m.mar),mn=p.mn||0,w=mn>=28?1:mn>=24?.5:0;return 1-w*Math.min(.06,.008*Math.max(0,M-6))}
const nbCtxNote=c=>{const x=c&&c.cx;if(!x)return '';const p=[],pc=v=>(v>1?'+':'')+Math.round((v-1)*100)+'%';
  if(Math.abs(x.def-1)>.008)p.push('defensa rival '+(x.def>1?'permisiva':'sólida')+' ('+pc(x.def)+')');
  if(Math.abs(x.pace-1)>.008)p.push('ritmo del partido '+pc(x.pace));
  if(x.bo!=null&&x.bo<.995)p.push('riesgo de partido desigual '+pc(x.bo));
  if(x.r&&x.r.b2b)p.push('back-to-back (−3%)');else if(x.r&&x.r.n4>=2)p.push('3.er juego en 4 noches (−1.5%)');else if(x.rest>1)p.push('equipo descansado (+1%)');
  return p.length?'<div class="mr-s" style="margin-top:6px">Contexto: '+p.join(' · ')+'</div>':''};
function gameModel(g){if(!g||!g.h||!g.a||!g.h.f||!g.a.f)return null;
  const L=NB.rt&&NB.rt.L,rh=g.h.r,ra=g.a.r;let hp,ap;
  if(L&&rh&&ra){const pfh=.5*g.h.f.pf+.5*rh.pf,pah=.5*g.h.f.pa+.5*rh.pa,pfa=.5*g.a.f.pf+.5*ra.pf,paa=.5*g.a.f.pa+.5*ra.pa;hp=L+.85*((pfh-L)+(paa-L))+1.5;ap=L+.85*((pfa-L)+(pah-L))-1.5}
  else{hp=(g.h.f.pf+g.a.f.pa)/2+1.5;ap=(g.a.f.pf+g.h.f.pa)/2-1.5}
  const r1=nbRest(g,g.h),r2=nbRest(g,g.a);hp-=restPen(r1);ap-=restPen(r2);
  return{hp,ap,tot:hp+ap,mar:hp-ap,rest:{h:r1,a:r2},rt:!!(L&&rh&&ra)}}

// ---- Escaneo ----
// Líneas gratis de ESPN (spread y total). Solo traen la línea, no el precio.
function espnLn(c,h,a){const o=(c.odds||[])[0];if(!o)return null;const r={},d=String(o.details||'').trim(),m=d.match(/^([A-Z]{2,4})\s+([+-]?\d+(?:\.\d+)?)$/);
  if(m){const n=+m[2];if(m[1]===h.ab)r.sp=n;else if(m[1]===a.ab)r.sp=-n}else if(/^(EVEN|PK)$/i.test(d))r.sp=0;
  if(o.overUnder!=null&&+o.overUnder>150)r.ou=+o.overUnder;
  return(r.sp!=null||r.ou!=null)?r:null}
async function nbTeam(g,s,inj){
  s.f=g.src==='API-NBA'?null:await teamForm(s.id);
  let all=[];
  // ESPN sigue siendo la primera fuente. Si falla o no trae historial suficiente, API-NBA aporta estadísticas reales por equipo.
  try{
    if(g.src==='API-NBA')throw new Error('calendario alternativo');
    const ro=await nbj(NE+'teams/'+s.id+'/roster'),A=(ro.athletes||[]).flatMap(x=>x.items||[x]).filter(x=>x&&x.id);
    const L=await pool(A,6,async a=>({a,g:await glog(a.id)}));
    all=L.filter(x=>x&&x.g&&x.g.length>=3).map(x=>{const n=x.a.displayName||x.a.fullName,r0=nzInj(((x.a.injuries||[])[0]||{}).status),s0=ns(n)||inj[nz(n)]||(r0?{s:r0,c:''}:null);return{id:x.a.id,n,pos:(x.a.position||{}).abbreviation||'',st:s0?s0.s:'',nt:s0?s0.c:'',tm:s.ab,g:x.g,mn:x.g.slice(0,8).reduce((t,r)=>t+r[0],0)/Math.min(8,x.g.length),src:'ESPN'}});
  }catch(e){s.espnPlayerErr=e.message}
  // No mezclar estadísticas históricas de API-NBA (2022–2024) con picks actuales.
  const outMin=all.filter(p=>p.st==='out'&&p.mn>=14).reduce((t,p)=>t+p.mn,0);s.out=all.filter(p=>p.st==='out'&&p.mn>=10).map(p=>p.n);s.boost=1+Math.min(.12,outMin/240*.5);
  s.pl=all.filter(p=>p.mn>=14&&p.st!=='out'&&p.g&&p.g.length>=3).sort((a,b)=>b.mn-a.mn).slice(0,NB.hunt?Math.min(NC.per,6):NC.per)}
async function nbScan(hunt){const msg=$('#nbmsg'),bs=[$('#nbgo'),$('#nbhunt')].filter(Boolean);bs.forEach(b=>b.disabled=true);NB.hunt=hunt===true;
  try{const d=new Date(Date.now()+NC.day*864e5),ds=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate()),apiDate=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());msg.textContent='Buscando partidos…';
    let sb=null,espnError='';try{sb=await nbj(NE+'scoreboard?dates='+ds)}catch(e){espnError=e.message}
    NB.g=(sb&&sb.events||[]).filter(e=>!(e.status&&e.status.type&&e.status.type.completed)&&!(e.status&&e.status.type&&e.status.type.state==='in')).slice(0,NB.hunt?12:NC.games).map(e=>{const c=e.competitions[0],t=h=>{const x=c.competitors.find(y=>y.homeAway===h).team;return{id:x.id,n:x.displayName,ab:x.abbreviation}};const g={id:e.id,date:e.date,h:t('home'),a:t('away'),pl:[],src:'ESPN'};g.ln=espnLn(c,g.h,g.a);return g});
    // No usar calendario histórico de API-NBA como si fueran partidos actuales.
    if(!NB.g.length){msg.textContent='No hay partidos NBA sin jugar para ese día.'+(espnError?' ESPN: '+espnError+'.':'');$('#nbres').innerHTML='';return}
    let oddsErr='';NB.od=null;if(NC.keys.trim()){msg.textContent='Cuotas…';try{NB.od=await nbOdds(NB.g)}catch(e){oddsErr=' Cuotas: '+e.message+'.'}}
    NB.rt=null;try{NB.rt=await nbRatings()}catch{}
    NB.g.forEach(g=>{g.h.r=NB.rt&&NB.rt.t[g.h.id]||null;g.a.r=NB.rt&&NB.rt.t[g.a.id]||null});
    const inj=await nbInj(),T=[];NB.g.forEach(g=>{T.push([g,g.h]);T.push([g,g.a])});let k=0;
    await pool(T,3,async([g,s])=>{try{await nbTeam(g,s,inj)}catch(e){if(s){s.f=s.f||null;s.pl=s.pl||[];s.out=s.out||[]}}msg.textContent='Equipos y jugadores '+(++k)+'/'+T.length+'…'});
    const nOd=NB.od?Object.keys(NB.od).length:0;
    msg.textContent='Listo. '+NB.g.length+' partidos ('+(NB.g.some(g=>g.src==='API-NBA')?'calendario API-NBA':'calendario ESPN')+').' +(NB.od?' Props de jugadores publicados en '+(NB.pn||0)+' partido(s).'+((NB.perr||[]).length?' ('+NB.perr.slice(0,2).join(' · ')+')':''):'')+(NB.rt?' Rival y ritmo: ratings de temporada aplicados.':' Sin ratings de temporada (ESPN standings): solo forma reciente.')+(NB.od?' Cuotas reales en '+nOd+' (~'+(3+5*nOd)+' créditos).':(NC.keys.trim()?'':' Sin llave de The Odds API: solo lecturas del modelo con líneas de ESPN, sin cuota real.'))+oddsErr;
    nbDraw()}
  catch(e){const at=String(e&&e.stack||'').split('\n').find(x=>/\.js/.test(x)&&!/Promise/.test(x));msg.textContent='Error: '+e.message+(at?' ['+at.trim().replace(/^at /,'').replace(/https?:\/\/[^/]+\//,'').slice(0,70)+']':'')+'. Usa «Probar fuentes».'}finally{bs.forEach(b=>b.disabled=false)}}

// ---- Dibujo ----
const f1=x=>x.toFixed(1);
function nbPropOpts(g,p,s){const P=proj(p.g,s);if(!P)return null;const bs=(p.tm===g.h.ab?g.h:g.a).boost||1;const cx=nbCtx(g,p.tm,s);cx.bo=nbBlow(g,p);P.m*=bs*cx.f*cx.bo;P.v*=bs*cx.f*cx.bo;P.bs=bs;P.cx=cx;const od=NB.od&&NB.od[g.id]&&NB.od[g.id].o,mk={pts:'player_points',reb:'player_rebounds',ast:'player_assists',tp:'player_threes',pra:'player_points_rebounds_assists'}[s],ov=od&&od[mk+'|'+nz(p.n)+'|Over'],un=od&&od[mk+'|'+nz(p.n)+'|Under'],key=g.id+p.id+s;
  const L=NB.ln[key]!=null?NB.ln[key]:(ov?ov.p:Math.floor(P.med)+.5),po=pOver(P,L),side=(o,pr,name)=>{const q=o&&o.p===L?o.q:null;return{name,pr,q,e:q?pr*q-1:null}};
  return{P,L,key,ov:side(ov,pMas(po),'Más'),un:side(un,1-po,'Menos'),real:!!ov}}
function propBlk(g,p,s){const o=nbPropOpts(g,p,s);if(!o)return '<p class="status">Pocos partidos para proyectar.</p>';const {P,L,key}=o,a=[...P.a].slice(0,10).reverse(),mx=Math.max(L*1.5,...a,1);
  const bars=a.map(x=>`<div class="nb-b"><i class="${x>L?'ok':'no'}" style="height:${Math.max(4,x/mx*100)}%"></i><span>${x}</span></div>`).join('');
  const sd=x=>{NB.reg[key+x.name]={t:`${p.n} ${STX[s][0]} ${x.name} ${L}`,p:x.pr,q:x.q,g:g.h.ab+'-'+g.a.ab,st:STX[s][0],gid:g.id,ko:g.date,meta:{t:'pr',pid:p.id,stat:s,side:x.name,line:L}};return `<button class="nb-s${x.e!=null&&x.e>.03?' va':''}" onclick="nbLog('${key+x.name}')"><b>${x.name} ${L}</b><span>${Math.round(x.pr*100)}%</span><small>${x.q?'@'+x.q+(x.e!=null?' · valor '+(x.e>=0?'+':'')+Math.round(x.e*100)+'%':''):'justa @'+(1/x.pr).toFixed(2)}</small></button>`};
  return `<div class="nb-bars" style="--ln:${L/mx*100}%">${bars}<u></u></div><div class="nb-ln">Proy. <b>${f1(P.m)}</b> · mediana ${P.med} · línea <input type="number" step=".5" value="${L}" onchange="NB.ln['${key}']=+this.value;nbDraw()"> ${o.real?'<em>cuota EE. UU.</em>':'<em>sin línea real</em>'}</div><div class="nb-sd">${sd(o.ov)}${sd(o.un)}</div>${P.cur<5?'<p class="status">Pocos juegos de esta temporada: se usa también la anterior y se recorta la confianza.</p>':''}${P.bs>1.02?'<p class="status">+'+Math.round((P.bs-1)*100)+'% por bajas del equipo.</p>':''}${nbCtxNote({cx:P.cx})}`}
// ---- Motor de picks NBA (mismas reglas de fondo que fútbol: cuota real, valor, ancla al mercado, veto) ----
function nbAll(g){const C=[];
  gameCands(g).forEach((c,i)=>C.push({k:'TG'+g.id+i,kind:'Partido',n:c.n,full:g.a.ab+'@'+g.h.ab+' · '+c.n,p:c.p,q:c.q,fair:c.fair==null?null:c.fair,real:true,meta:c.meta||null}));
  [g.h,g.a].forEach(s=>s.pl.forEach(p=>Object.keys(STX).forEach(st=>{const o=nbPropOpts(g,p,st);if(!o)return;const a=o.ov.q,b=o.un.q,pf=a&&b?[(1/a)/(1/a+1/b),(1/b)/(1/a+1/b)]:[null,null];
    [o.ov,o.un].forEach((x,i)=>C.push({k:'T'+o.key+x.name,kind:STX[st][0],n:p.n+' '+STX[st][0]+' '+x.name+' '+o.L,full:p.n+' '+STX[st][0]+' '+x.name+' '+o.L,p:x.pr,q:x.q,fair:pf[i],real:o.real,cur:o.P.cur,na:o.P.a.length,bs:o.P.bs,cx:o.P.cx,arr:o.P.a.slice(0,10),L:o.L,side:x.name,meta:{t:'pr',pid:p.id,stat:st,side:x.name,line:o.L}}))})));
  // Líneas alternativas con cuota real (opcional): permiten líneas conservadoras que sí existen en la casa
  if(NC.alt){const od=NB.od&&NB.od[g.id]&&NB.od[g.id].o;if(od){const AM={pts:'player_points_alternate',reb:'player_rebounds_alternate',ast:'player_assists_alternate',tp:'player_threes_alternate'};
    [g.h,g.a].forEach(s=>s.pl.forEach(p=>Object.keys(AM).forEach(st=>{const pre=AM[st]+'|'+nz(p.n)+'|Over@',ks=Object.keys(od).filter(k=>k.startsWith(pre));if(!ks.length)return;const o=nbPropOpts(g,p,st);if(!o)return;const PA=nbAnchorPA(o);if(!PA)return;
      ks.forEach(k=>{const a=od[k],L=a.p;if(L==null||a.q==null||L===o.L)return;const rO=pOver(PA,L),tx=p.n+' '+STX[st][0]+' Más '+L+' (alt.)';
        C.push({k:'TA'+g.id+p.id+st+L,kind:STX[st][0],n:tx,full:tx,p:nbAW(st)*pMas(pOver(o.P,L))+(1-nbAW(st))*rO,anch:true,q:a.q,fair:rO,real:true,cur:o.P.cur,na:o.P.a.length,bs:o.P.bs,cx:o.P.cx,arr:o.P.a.slice(0,10),L,side:'Más',meta:{t:'pr',pid:p.id,stat:st,side:'Más',line:L}})})})))}}
  return C}
// Si un tipo de pick lleva 10+ resueltos y acierta 8+ puntos menos de lo que prometía, solo se propone con más exigencia
// Se evalúa por tipo Y lado (los «Menos» de puntos iban bien y los «Más» muy mal: mezclarlos lo ocultaba).
// 10+ resueltos y −8 pts: exige más. 25+ resueltos y −12 pts: NO se recomienda (se puede seguir registrando a mano para seguir midiendo).
function nbHist(kind,side,alt){
  const sd=x=>(x.meta&&x.meta.side)||(/\bMás\b/.test(x.t||'')?'Más':/\bMenos\b/.test(x.t||'')?'Menos':''),al=x=>/\(alt\.\)/.test(x.t||'');
  const D=NB.picks.filter(x=>(x.res==='w'||x.res==='l')&&x.st===kind&&(kind==='Partido'||((!side||sd(x)===side)&&!!alt===al(x))));
  const n=D.length;if(n<8)return null;
  const w=D.filter(x=>x.res==='w').length,pr=D.reduce((t,x)=>t+x.p,0)/n,hit=w/n;return{n,hit,pr,up:hit+1.28*Math.sqrt(Math.max(hit*(1-hit),.02)/n)}}
// Corrección adaptativa por tipo/lado: la probabilidad se ajusta con el déficit (o exceso) observado en tu historial, encogido para no seguir el ruido.
// Ejemplo: «Más» de puntos 44% real contra 58% prometido (45 picks) → −10 pts. No oculta nada: el pick solo sale si todavía tiene ventaja después de corregir.
function nbCal(kind,side,alt){const h=nbHist(kind,side,alt);if(!h)return 0;return Math.max(-.15,Math.min(.05,(h.hit-h.pr)*h.n/(h.n+20)))}
// Bloqueo (solo si lo activas en Ajustes): el tipo no se recomienda cuando incluso el extremo optimista (90%) queda por debajo de lo prometido.
function nbGate(kind,side,alt){if(!NC.blk)return null;const h=nbHist(kind,side,alt);if(!h)return null;
  if(h.up<h.pr)return{block:true,n:h.n,hit:h.hit,pr:h.pr,kind,side,alt:!!alt};
  return h.n>=10&&h.hit<h.pr-.08?{p:.66,e:.06}:null}
// Racha contra la línea: cuántos de los últimos partidos cumplieron el lado propuesto. «Más rojo que verde» en las barras = no se recomienda (ajustable en Ajustes → NBA).
const nbHrMin=()=>Math.min(.8,Math.max(0,(NC.hr!=null&&NC.hr!==''?+NC.hr:50)/100));
function nbHr(arr,L,side){if(!Array.isArray(arr)||arr.length<6||L==null)return null;const ok=x=>side==='Más'?x>L:x<L,k=arr.filter(ok).length,a5=arr.slice(0,5);return{n:arr.length,k,n5:a5.length,k5:a5.filter(ok).length}}
const nbHrOK=(arr,L,side)=>{const h=nbHr(arr,L,side);return !h||(h.k/h.n>=nbHrMin()&&h.k5>=2)};
function nbCands(g){const out=[],veto=[],why={tot:0,noq:0,veto:0,gate:0,q:0,p:0,e:0,hr:0},mw=nbMW(),me=nbME();
  // Umbrales propios de NBA: antes se tomaba el rango de cuota y la ventaja del modo de FÚTBOL (cuota máxima 1.9), lo que dejaba fuera casi todos los props a @1.91 o más.
  for(const c of nbAll(g)){
    why.tot++;
    if(!c.real||c.q==null||c.q<1.01){why.noq++;continue}
    if(!c.anch&&c.fair!=null&&c.p-c.fair>.15){veto.push({n:c.n,p:c.p,ref:c.fair});why.veto++;continue}
    const isAlt=/\(alt\.\)/.test(c.n||''),cal=nbCal(c.kind,c.side,isAlt),pr=Math.max(.05,Math.min(.95,(c.anch?c.p:(c.fair!=null?mw*c.p+(1-mw)*c.fair:c.p))+cal)),e=pr*c.q-1;
    const GT=nbGate(c.kind,c.side,isAlt);if(GT&&GT.block){why.gate++;continue}
    const hr=c.kind==='Partido'?null:nbHr(c.arr,c.L,c.side);if(hr&&!(hr.k/hr.n>=nbHrMin()&&hr.k5>=2)){why.hr++;continue}
    if(c.q<1.2||c.q>2.6){why.q++;continue}
    if(pr<.52||(GT&&pr<GT.p)){why.p++;continue}
    if(e<me||e>.25||(GT&&e<GT.e)){why.e++;continue}
    const sc=pr*.6+Math.min(e,.12)*1.5+(c.kind==='Partido'?.01:0)-(c.cur!=null&&c.cur<5?.03:0)-(c.fair==null&&!c.anch?.02:0);
    out.push(Object.assign({},c,{p:pr,pm:c.p,e,sc,hr,cal,meta:c.meta&&hr?Object.assign({},c.meta,{h:hr.k,hn:hr.n,h5:hr.k5}):c.meta}))}
  return{out:out.sort((a,b)=>b.sc-a.sc),veto,why}}
function nbWhy(w){if(!w||!w.tot)return '';return `Filtros: de ${w.tot} líneas, ${w.noq} sin cuota real, ${w.gate} bloqueadas (opción activada), ${w.q} con cuota fuera de @1.20–@2.60, ${w.p} con probabilidad baja (menos de 52%), ${w.e} con ventaja menor a ${Math.round(nbME()*100)}%, ${w.hr||0} con racha en contra (barras más rojas que verdes), ${w.veto} donde el modelo se aleja mucho del mercado. `}
// Sin cuota real: solo mercados de partido (con línea de ESPN o moneyline) y con tope de stake bajo.
function nbLean(g){if(!gameModel(g))return null;const c=nbAll(g).filter(x=>x.kind==='Partido'&&x.q==null&&x.p>=.55).sort((a,b)=>b.p-a.p)[0];return c?Object.assign({},c,{e:null,sc:c.p}):null}
// Pick de jugador sin cuota real: busca una línea conservadora (segunda peor marca de los últimos 10) que el modelo y el historial respaldan.
function nbLeanProp(g){let best=null;NB.dg=NB.dg||{n:0,ok:0};
  [g.h,g.a].forEach(s=>s.pl.forEach(p=>{if(p.st||p.mn<20)return;Object.keys(STX).forEach(st=>{
    const P=proj(p.g,st);NB.dg.n++;if(!P||P.a.length<8)return;NB.dg.ok++;
    const bs=s.boost||1,cx=nbCtx(g,p.tm,st);P.cx=cx;P.m*=cx.f;P.v*=cx.f;const a=P.a.slice(0,10),srt=[...a].sort((x,y)=>x-y),L=srt[1]-.5;
    if(L<.5||L<.6*P.med)return;
    const hits=a.filter(x=>x>L).length/a.length,po=pOver({m:P.m*bs,v:P.v*bs,cur:P.cur},L),pe=(hits*a.length+2)/(a.length+4),pp=Math.min(po,pe);
    if(hits<.8||pp<(P.cur>=5?.66:.6))return;
    const c={k:'TP'+g.id+p.id+st,kind:STX[st][0],n:p.n+' '+STX[st][0]+' Más '+L,full:p.n+' '+STX[st][0]+' Más '+L,p:pp,q:null,e:null,fair:null,real:false,cur:P.cur,na:a.length,bs,hits:a.filter(x=>x>L).length+'/'+a.length,sc:pp,cx:P.cx,arr:a,L,side:'Más',meta:{t:'pr',pid:p.id,stat:st,side:'Más',line:L}};
    if(!best||c.sc>best.sc)best=c})}));
  return best}
// Barras estilo props.cash: últimos 10 juegos contra la línea + aciertos de los últimos 5 y 10
function nbBars(c){if(!c.arr||c.L==null)return '';const a=[...c.arr].slice(0,10),over=c.side!=='Menos',hit=x=>over?x>c.L:x<c.L,o=[...a].reverse(),mx=Math.max(c.L*1.5,...a,1);
  const bars=o.map(x=>`<div class="nb-b"><i class="${hit(x)?'ok':'no'}" style="height:${Math.max(4,x/mx*100)}%"></i><span>${x}</span></div>`).join('');
  const hr=n=>{const z=a.slice(0,n),h=z.filter(hit).length;return `<span class="chip2 ${z.length&&h/z.length>=.7?'ok':'bad'}">Últ. ${n}: ${h}/${z.length}</span>`};
  const avg=a.reduce((t,x)=>t+x,0)/a.length;
  return `<div class="nb-bars" style="--ln:${c.L/mx*100}%">${bars}<u></u></div><div class="nb-ln">Línea <b>${c.L}</b> (${over?'más':'menos'}) · promedio <b>${f1(avg)}</b> · ${hr(5)} ${hr(10)}</div>`}
function nbStake(c){let b=c.p>=.7?7:c.p>=.63?6:c.p>=.58?5:4;
  if(c.e==null||c.e<.03)b=Math.min(b,3);else if(c.e<.06)b=Math.min(b,5);else if(c.e<.1)b=Math.min(b,6);
  if(c.fair==null)b=Math.min(b,4);
  if(c.kind!=='Partido'&&((c.cur!=null&&c.cur<5)||(c.na!=null&&c.na<8)))b=Math.min(b,4);
  if(c.bs>1.02)b-=1;
  return Math.max(1,Math.min(9,b))}
function nbWhy(g,veto){
  if(!gameModel(g))return 'Sin datos suficientes de los equipos (ESPN no devolvió sus últimos partidos).';
  const t=nbAll(g).filter(x=>x.kind==='Partido').sort((a,b)=>b.p-a.p)[0],dg=t?' Mejor lectura del modelo: '+esc(t.n)+' ('+Math.round(t.p*100)+'%), sin ventaja suficiente: partido parejo.':'';
  if(!NB.od)return 'Partido parejo para el modelo (ninguna lectura llega a 55%) y no hay cuotas reales (falta la llave de The Odds API o no se emparejó).'+dg;
  if(veto&&veto.length){const v=veto.sort((a,b)=>(b.p-b.ref)-(a.p-a.ref))[0];return 'El modelo está mucho más optimista que el mercado en '+esc(v.n)+' (modelo '+Math.round(v.p*100)+'% contra '+Math.round(v.ref*100)+'% del mercado). Se descarta: suele ser error del modelo.'}
  {const F=FM();return 'Ningún mercado cumple a la vez cuota de '+F.qa+' a '+F.qb+', probabilidad suficiente y valor de '+Math.round(Math.max(F.ea,.01)*100)+'% a '+Math.round(F.eb*100)+'% (filtro «'+({s:'estricto',b:'equilibrado',w:'amplio'}[cfg.fm||'b'])+'» de Ajustes).'+dg}}
// Mensaje según el motivo real por el que un pick no tiene cuota (antes siempre pedía la llave, aunque ya estuviera conectada)
function nbNoOddsNote(g,c){
  const key=NC.keys&&NC.keys.trim(),od=NB.od&&NB.od[g.id]&&NB.od[g.id].o;
  if(!key)return 'Sin cuota real no hay valor comprobable. Solo úsalo si tu casa paga al menos la cuota mínima. Con una llave gratis de The Odds API la app verifica el valor.';
  if(!od)return 'The Odds API está conectada, pero aún no devuelve cuotas de este partido (las casas suelen publicarlas pocas horas antes). Vuelve a escanear más tarde; mientras, usa este pick solo si tu casa paga al menos la cuota mínima.';
  const props=Object.keys(od).some(k=>k.startsWith('player_'));
  if(c&&c.kind!=='Partido'&&!props)return 'Hay cuotas del partido, pero The Odds API aún no publica props de jugadores para él. Vuelve a escanear más tarde.';
  return (c&&c.kind!=='Partido'?'Las casas de EE. UU. no ofrecen esa línea para este jugador.':'No hay cuota para este mercado de partido.')+' Confirma en tu casa que paga al menos la cuota mínima.';
}
function nbTicket(g,c,lean,veto,label){
  if(!c)return '<div class="nopick2"><b>Sin pick con ventaja clara</b><p>'+nbWhy(g,veto)+'</p></div>';
  const st=nbStake(c);
  NB.reg[c.k]={t:c.full,p:c.p,q:c.q,g:g.a.ab+'@'+g.h.ab,st:c.kind,sk:st,gid:g.id,ko:g.date,meta:c.meta||null};
  return `<div class="tk ${lean?'':'A'}"><small class="tkl">${label||(lean?'LECTURA DEL MODELO · SIN CUOTA REAL':'PICK DE LA APP · SEGÚN REGLAS')}</small><div class="tk1"><b class="n">${esc(c.n)}</b></div>
<div class="tk2"><span><b>${Math.round(c.p*100)}%</b> prob.</span>${c.q?`<span>cuota <b>@${c.q}</b></span><span>valor <b>${c.e>=0?'+':''}${Math.round(c.e*100)}%</b></span><span>mínima para valor <b>@${(1.04/c.p).toFixed(2)}</b></span>`:`<span>cuota mínima <b>@${(1.05/c.p).toFixed(2)}</b></span>`}<span>stake base <b>${st}/9</b></span></div>
<div class="meter${st>=5?' hi':''}" role="img" aria-label="Stake ${st} de 9">${Array.from({length:9},(_,k)=>`<i class="${k<st?'f':''}"></i>`).join('')}</div>
${nbBars(c)}${nbCtxNote(c)}${c.hits?'<div class="mr-s" style="margin-top:6px">Superó esa línea en <b>'+c.hits+'</b> de sus últimos partidos. Verifica que tu casa tenga esa línea (o más baja) y confirma que juega.</div>':''}${lean?'<div class="tkw">'+nbNoOddsNote(g,c)+'</div>':''}
<div class="acts2" style="margin-top:8px"><button class="btn s" onclick="nbLog('${c.k}')">＋ Registrar pick</button></div></div>`}
// ===== Proyección, mercados y jugadores: menú por pestañas dentro de cada partido =====
const NB_STATS=['pts','reb','ast','tp','pra'];
function nbProjHtml(g){const m=gameModel(g);if(!m)return '<p class="status">Sin datos suficientes del equipo.</p>';
  const ob=[...(g.a.out||[]).map(x=>g.a.ab+' '+esc(x)),...(g.h.out||[]).map(x=>g.h.ab+' '+esc(x))],rs=[];
  if(m.rest.h.b2b)rs.push(g.h.ab+' juega back-to-back');else if(m.rest.h.n4>=2)rs.push(g.h.ab+': 3.er juego en 4 noches');
  if(m.rest.a.b2b)rs.push(g.a.ab+' juega back-to-back');else if(m.rest.a.n4>=2)rs.push(g.a.ab+': 3.er juego en 4 noches');
  const lead=m.hp>=m.ap?g.h:g.a,mar=Math.abs(m.hp-m.ap),hi=m.hp>=m.ap;
  return `<div class="nbx-score"><div class="nbx-tm${hi?'':' lead'}"><small>${esc(g.a.ab)}</small><b>${Math.round(m.ap)}</b></div><div class="nbx-mid"><small>Total proyectado</small><b>${f1(m.tot)}</b><small>${esc(lead.ab)} por ${f1(mar)}</small></div><div class="nbx-tm${hi?' lead':''}"><small>${esc(g.h.ab)}</small><b>${Math.round(m.hp)}</b></div></div>`
   +((ob.length||rs.length)?`<div class="nbx-chips">${ob.map(x=>`<span class="ch bad">${x} · baja</span>`).join('')}${rs.map(x=>`<span class="ch am">${esc(x)}</span>`).join('')}</div>`:'<p class="status">Sin bajas reportadas ni descansos cortos (puede estar incompleto).</p>')
   +`<p class="status">${m.rt?'Incluye fuerza de ataque y defensa de cada equipo en la temporada.':'Solo forma reciente: no se pudieron leer los ratings de temporada.'}</p>`}
function nbMktHtml(g){if(!gameModel(g))return '<p class="status">Sin datos suficientes del equipo.</p>';
  const C=gameCands(g);if(!C.length)return '<p class="status">Sin mercados de partido disponibles.</p>';
  return '<div class="nbx-mk">'+C.map((c,i)=>{const k=g.id+'G'+i,e=c.q?c.p*c.q-1:null;
    NB.reg[k]={t:g.a.ab+'@'+g.h.ab+' '+c.n,p:c.p,q:c.q,g:'',st:'Partido',gid:g.id,ko:g.date,meta:c.meta||null};
    return `<div class="nbx-m${e!=null&&e>.03?' va':''}"><div class="nbx-mh"><span>${esc(c.n)}</span><b>${Math.round(c.p*100)}%</b></div><div class="nbx-bar"><i style="width:${Math.max(3,Math.round(c.p*100))}%"></i></div><div class="nbx-mf"><small>${c.q?'@'+c.q+' · valor '+(e>=0?'+':'')+Math.round(e*100)+'%':'justa @'+(1/c.p).toFixed(2)+' · sin cuota real'}</small>${c.q?`<button class="btn s" onclick="nbLog('${k}')">＋ Registrar</button>`:''}</div></div>`}).join('')+'</div><p class="status">Probabilidades de partido recortadas por historial: acertaron menos de lo que prometían.</p>'}
function nbPlayersHtml(g){
  const st=(NB.gs=NB.gs||{})[g.id]||'pts',so=(NB.ps=NB.ps||{})[g.id]||'mn',op=NB.op=NB.op||{};
  const rows=[g.h,g.a].flatMap(t=>t.pl).map(p=>{const o=nbPropOpts(g,p,st);const ev=o?Math.max(o.ov.e==null?-9:o.ov.e,o.un.e==null?-9:o.un.e):-9;return{p,o,ev}});
  rows.sort(so==='ev'?(a,b)=>b.ev-a.ev||b.p.mn-a.p.mn:(a,b)=>b.p.mn-a.p.mn);
  const ctl=`<div class="nbx-ctl"><div class="nbx-st">${NB_STATS.map(k=>`<button class="${k===st?'on':''}" onclick="nbStat('${g.id}','${k}')">${STX[k][0]}</button>`).join('')}</div><div class="nbx-so"><span>Ordenar</span><button class="${so==='mn'?'on':''}" onclick="nbSort('${g.id}','mn')">Minutos</button><button class="${so==='ev'?'on':''}" onclick="nbSort('${g.id}','ev')">Mejor valor</button></div></div>`;
  if(!rows.length)return ctl+'<p class="status">ESPN no devolvió jugadores para este partido: usa «Probar fuentes».</p>';
  const body=rows.map(({p,o,ev})=>{
    const who=`<div class="nbx-pn"><b>${esc(p.n)}</b><small>${p.tm} · ${p.pos} · ${Math.round(p.mn)} min${p.st?' · <i class="bad">'+({doubt:'Duda fuerte',q:'Duda'}[p.st]||p.st)+'</i>':''}</small></div>`;
    if(!o)return `<div class="nbx-p nbx-na">${who}<small>Pocos partidos para proyectar</small></div>`;
    const key=o.key,va=ev>.03,pv=Math.round(o.ov.pr*100),pu=Math.round(o.un.pr*100),lead=pv>=pu;
    return `<details class="nbx-p${va?' va':''}" ${op[key]?'open':''} ontoggle="NB.op['${key}']=this.open"><summary>${who}<div class="nbx-pj"><b>${f1(o.P.m)}</b><small>línea ${o.L}</small></div><div class="nbx-pp"><span class="o${lead?' lead':''}">Más ${pv}%</span><span class="u${lead?'':' lead'}">Menos ${pu}%</span>${va?`<em>valor +${Math.round(ev*100)}%</em>`:''}</div></summary>${propBlk(g,p,st)}</details>`}).join('');
  return ctl+`<div class="nbx-pl">${body}</div>`+(()=>{const k=STX[st][0],hm=nbHist(k,'Más',false),cm=nbCal(k,'Más',false);return hm&&cm<=-.03?`<p class="status"><b>«Más» de ${k} corregido:</b> en tu historial acertó ${Math.round(hm.hit*100)}% prometiendo ${Math.round(hm.pr*100)}% (${hm.n} picks), así que su probabilidad se baja ${Math.round(-cm*100)} puntos antes de calcular la ventaja. Sale solo si aún tiene valor.</p>`:'<p class="status">«Más» recortado 10 puntos por tu historial general. «Menos» sin recorte.</p>'})()}
function nbStat(gid,k){(NB.gs=NB.gs||{})[gid]=k;nbRefPl(gid)}
function nbSort(gid,v){(NB.ps=NB.ps||{})[gid]=v;nbRefPl(gid)}
function nbRefPl(gid){const g=NB.g.find(x=>String(x.id)===String(gid)),el=document.getElementById('nbpl'+gid);if(g&&el)el.innerHTML=nbPlayersHtml(g)}
function nbTabG(gid,t){(NB.gt=NB.gt||{})[gid]=t;const r=document.getElementById('nbtabs'+gid);if(!r)return;r.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===t));r.parentElement.querySelectorAll('.nbx-pane').forEach(p=>{p.hidden=p.dataset.t!==t})}
function nbTabsHtml(g){const t=(NB.gt=NB.gt||{})[g.id]||'jug',T=[['proj','Proyección'],['mkt','Mercados'],['jug','Jugadores']];
  return `<div class="nbx"><div class="nbx-tabs" id="nbtabs${g.id}">${T.map(([k,l])=>`<button data-t="${k}" class="${k===t?'on':''}" onclick="nbTabG('${g.id}','${k}')">${l}</button>`).join('')}</div>`
   +`<div class="nbx-pane" data-t="proj" ${t==='proj'?'':'hidden'}>${nbProjHtml(g)}</div>`
   +`<div class="nbx-pane" data-t="mkt" ${t==='mkt'?'':'hidden'}>${nbMktHtml(g)}</div>`
   +`<div class="nbx-pane" data-t="jug" ${t==='jug'?'':'hidden'}><div id="nbpl${g.id}">${nbPlayersHtml(g)}</div></div></div>`}
function nbCard(g){
  const R0=nbCands(g),best=R0.out[0]||null,lean=best?null:nbLean(g),pr=R0.out.find(c=>c.kind!=='Partido'&&(!best||c.k!==best.k)),pl=pr||((best&&best.kind!=='Partido')?null:(NC.lp?nbLeanProp(g):null)),pcard=pl?nbTicket(g,pl,!pr,null,pr?'PICK DE JUGADOR · SEGÚN REGLAS':'PICK DE JUGADOR · SIN CUOTA REAL'):'<div class="nopick2"><b>Sin pick de jugador</b><p>'+nbWhy(R0.why)+'Ningún jugador cumple la línea en 8 de 10 partidos con 20+ minutos y sin duda de lesión. Jugadores leídos: '+[g.h,g.a].reduce((t,x)=>t+x.pl.length,0)+(NB.g.length&&![g.h,g.a].some(x=>x.pl.length)?'. ESPN no devolvió estadísticas de jugadores para este partido: usa «Probar fuentes».':'. Con la temporada recién empezada se usan juegos de la temporada pasada y el filtro es más estricto.')+'</p></div>',tm=new Date(g.date).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  const top=best||lean||pr||pl;
  const player=pr||pl;
  const topTxt=top?esc(top.n)+' · '+Math.round(top.p*100)+'%':'Sin pick destacado';
  const playerTxt=player?('Jugador: '+esc(player.n)+' · '+Math.round(player.p*100)+'%'):'Jugador: sin pick que pase los filtros';
  return `<details class="nb-game" ${(NB.og||{})[g.id]?'open':''} ontoggle="(NB.og=NB.og||{})['${g.id}']=this.open"><summary><span class="nb-game-title"><span class="pill">NBA</span><b>${esc(g.a.n)} @ ${esc(g.h.n)}</b><small>${dlab(g.date)}${tm}</small></span><span class="nb-game-picks"><b>${topTxt}</b><small>${playerTxt}</small></span><span class="nb-game-arrow">⌄</span></summary><article class="card mc"><div class="mh"><span class="pill">NBA</span><span class="ko">${dlab(g.date)}${tm}</span></div><div class="mt"><b>${esc(g.a.n)}</b><em>@</em><b>${esc(g.h.n)}</b></div>
${nbTicket(g,best||lean,!best&&!!lean,R0.veto)}
${pcard}
<div class="acts2"><button class="btn" onclick="nbAI('${g.id}')">✦ Análisis IA</button></div><div class="ai" id="nbai${g.id}" hidden></div>
${nbTabsHtml(g)}</article></details>`}
function nbHealthHtml(){
  if(!NB.g||!NB.g.length)return '';
  const pls=NB.g.flatMap(g=>[g.h,g.a].flatMap(t=>t.pl||[])),rows=p=>p.g.filter(r=>r[0]>=8),big=pls.filter(p=>p.mn>=20&&Array.isArray(p.g)&&rows(p).length>=5),share=f=>big.length?big.filter(f).length/big.length:0,items=[],add=(l,t)=>items.push([l,t]);
  if(big.length<5)add(1,`Pocos jugadores con historial suficiente (${big.length}).`);
  else{
    const badR=share(p=>rows(p).every(r=>r[2]==null||!r[2]))>.2,bad3=(share(p=>rows(p).every(r=>r[4]==null))>.2||share(p=>rows(p).some(r=>r[4]>0))<.4),badP=share(p=>rows(p).every(r=>!r[1]))>.1,badA=share(p=>rows(p).every(r=>r[3]==null))>.2;
    if(badR)add(2,'Rebotes: casi todos los jugadores aparecen en 0 o sin dato. No uses REB ni PRA hasta revisarlo.');
    if(bad3)add(2,'Triples: casi nadie aparece con triples. No uses 3PM hasta revisarlo.');
    if(badP)add(2,'Puntos: muchos jugadores aparecen en 0.');
    if(badA)add(2,'Asistencias: faltan datos.');
    if(!(badR||bad3||badP||badA))add(0,`Puntos, rebotes, asistencias y triples leídos bien (${big.length} jugadores revisados).`);
  }
  const og=NB.g.filter(g=>NB.od&&NB.od[g.id]&&Object.keys(NB.od[g.id].o||{}).length).length;add(og===NB.g.length?0:og?1:2,`Cuotas de jugadores en ${og} de ${NB.g.length} partidos.`);
  if(NB.cred!=null)add(NB.cred<20?2:NB.cred<60?1:0,`Créditos restantes de The Odds API: ${NB.cred}.`);
  let unm=0;const exs=[];NB.g.forEach(g=>{const od=NB.od&&NB.od[g.id]&&NB.od[g.id].o;if(!od)return;const ros=new Set([g.h,g.a].flatMap(t=>(t.pl||[]).map(p=>nz(p.n)))),seen=new Set();
    Object.keys(od).forEach(k=>{const m=k.split('|');if(m.length<3||!/^player_/.test(m[0])||seen.has(m[1]))return;seen.add(m[1]);if(!ros.has(m[1])){unm++;if(exs.length<3)exs.push(m[1])}})});
  add(unm?1:0,unm?`${unm} jugador${unm===1?'':'es'} con cuota no se emparejó con la plantilla (la unión es por nombre): ${exs.join(', ')}${unm>3?'…':''}. Esas líneas no se usan.`:'Todos los jugadores con cuota se emparejaron con la plantilla.');
  const ig=NB.g.filter(g=>(g.h.out||[]).length||(g.a.out||[]).length).length;add(ig?0:1,ig?`Bajas reportadas en ${ig} de ${NB.g.length} partidos.`:'Ningún partido trae bajas reportadas (puede estar incompleto).');
  if(NC.alt){const na=NB.g.reduce((t,g)=>t+Object.keys((NB.od&&NB.od[g.id]&&NB.od[g.id].o)||{}).filter(k=>/alternate/.test(k)).length,0);add(na?0:1,na?`Líneas alternativas recibidas: ${na}.`:'«Incluir líneas alternativas» está activo pero no llegó ninguna (¿sin créditos o mercado no disponible?).')}
  {const W={tot:0,noq:0,veto:0,gate:0,q:0,p:0,e:0,hr:0};let ok=0;NB.g.forEach(g=>{try{const r=nbCands(g);ok+=r.out.length;Object.keys(W).forEach(k=>W[k]+=r.why[k]||0)}catch{}});
   add(ok?0:1,`${nbWhy(W)}Resultado: ${ok} pick${ok===1?'':'s'} que pasan todos los filtros.`)}
  const bl=[];['PTS','REB','AST','3PM','PRA'].forEach(k=>['Más','Menos'].forEach(sd=>[false,true].forEach(al=>{const h=nbHist(k,sd,al),c=nbCal(k,sd,al);if(h&&Math.abs(c)>=.03)bl.push(`${k} «${sd}»${al?' alternativas':''} ${c>0?'+':''}${Math.round(c*100)} pts (${Math.round(h.hit*100)}% real contra ${Math.round(h.pr*100)}% prometido, ${h.n} picks)`)})));
  {const hp=nbHist('Partido','',false),cp=nbCal('Partido','',false);if(hp&&Math.abs(cp)>=.03)bl.push(`mercados de partido ${cp>0?'+':''}${Math.round(cp*100)} pts (${Math.round(hp.hit*100)}% contra ${Math.round(hp.pr*100)}%, ${hp.n} picks)`)}
  if(bl.length)add(1,'Probabilidad corregida por tu historial: '+bl.join(' · ')+(NC.blk?' (además tienes activado el bloqueo)':'')+'.');
  const w=Math.max(...items.map(x=>x[0]));
  return `<details class="card nbh" ${w>=2?'open':''}><summary><b>Salud de datos</b> <span class="ch ${w>=2?'bad':w?'am':'ok'}">${w>=2?'revisar':w?'atención':'todo bien'}</span></summary>${items.map(([l,t])=>`<p class="nbh-i"><span>${['✓','⚠','✗'][l]}</span>${esc(t)}</p>`).join('')}</details>`}
function nbDraw(){nbK();const box=$('#nbres');if(!NB.g.length){box.innerHTML='';return}NB.reg={};setTimeout(()=>{try{window.alertNBA&&alertNBA()}catch{}try{nbClv()}catch{}},0);
  let head='';
  if(NB.hunt){
    const real=NB.g.map(g=>({g,c:nbCands(g).out[0]})).filter(x=>x.c).sort((a,b)=>b.c.sc-a.c.sc).slice(0,3);
    const lean=real.length?[]:NB.g.flatMap(g=>[{g,c:nbLean(g)},{g,c:(NC.lp?nbLeanProp(g):null)}]).filter(x=>x.c).sort((a,b)=>b.c.p-a.c.p).slice(0,3);
    const L=real.length?real:lean,isLean=!real.length;
    head=`<div class="card"><h2>Mejor pick NBA</h2><small>${L.length?(isLean?'Ningún mercado tiene cuota real con valor (o falta la llave de cuotas). Estas son las lecturas más fuertes del modelo, sin cuota verificada.':'Los '+L.length+' picks con mejor puntaje de '+NB.g.length+' partidos revisados. Cuota real, valor estimado entre 2% y 22% y sin contradecir al mercado.'):'De '+NB.g.length+' partidos revisados, ninguno tiene un pick que pase los filtros. Es normal: casi nunca hay.'}</small>${L.map(x=>`<div class="mt" style="margin-top:12px"><b>${esc(x.g.a.n)}</b><em>@</em><b>${esc(x.g.h.n)}</b></div>${nbTicket(x.g,x.c,isLean)}`).join('')}</div>`}
  box.innerHTML=nbHealthHtml()+head+NB.g.map(nbCard).join('');nbPicks()}
const nbKey=x=>x.meta?x.gid+JSON.stringify({...x.meta,mar:undefined,spr:undefined,h:undefined,hn:undefined,h5:undefined}):x.t+'|'+x.d;
// CLV de NBA: cada vez que vuelves a escanear antes del partido, la cuota actual de tus picks pendientes queda como «última cuota vista» (qc).
// Si tu cuota fue mayor que esa, conseguiste mejor precio que el mercado después. Solo cuenta si pasaron 20+ min desde que lo registraste.
function nbClv(){const now=Date.now();let ch=0;
  Object.values(NB.reg||{}).forEach(r=>{if(!r.meta||!(r.q>1))return;const key=nbKey({meta:r.meta,gid:r.gid}),k=NB.picks.find(x=>!x.res&&x.q>1&&x.meta&&nbKey(x)===key);if(!k)return;
    const ko=Date.parse(k.ko);if(!ko||now>=ko||(k.ts&&now-k.ts<20*6e4))return;if(r.q!==k.qc){k.qc=r.q;k.qct=now;ch++}});
  if(ch)SV('nbapicks',NB.picks)}
function nbLog(k){const r=NB.reg[k];if(!r)return;
  // Se guarda el margen esperado del partido (modelo y línea de mercado) para medir después si los «Más» fallan más en partidos desiguales (titulares que descansan).
  const gx=(NB.g||[]).find(x=>String(x.id)===String(r.gid)),gm=gx&&gameModel(gx),mx={};if(gm)mx.mar=+Math.abs(gm.mar).toFixed(1);if(gx&&gx.ln&&gx.ln.sp!=null&&!isNaN(+gx.ln.sp))mx.spr=Math.abs(+gx.ln.sp);
  const kf=nbKey;if(NB.picks.some(x=>kf(x)===kf({meta:r.meta,gid:r.gid||null,t:r.t,d:today()}))){toast('Ese pick ya está registrado');return}NB.picks.unshift({id:Date.now(),t:r.t,p:+r.p.toFixed(3),q:r.q,st:r.st||'',sk:r.sk||null,gid:r.gid||null,ko:r.ko||null,meta:r.meta?{...r.meta,...mx}:null,res:null,d:today(),ts:Date.now()});SV('nbapicks',NB.picks);nbPicks();toast('Pick NBA registrado')}
function nbK(){const D=NB.picks.filter(x=>x.res),w=D.filter(x=>x.res==='w').length,E=D.reduce((t,x)=>t+x.p,0);NB.k=Math.max(.45,Math.min(.85,.75*(D.length>=8?(w+6)/(E+6):1)))}
// ---- Registro de aciertos NBA (mismo estilo del menú Modelo de fútbol) ----
function nbTab(t){NB.tab=t;nbPicks()}
function nbSetRes(id,r){const k=NB.picks.find(x=>String(x.id)===String(id));if(!k)return;k.res=r;SV('nbapicks',NB.picks);nbPicks()}
function nbDel(id){NB.picks=NB.picks.filter(x=>String(x.id)!==String(id));SV('nbapicks',NB.picks);nbPicks()}
// Resuelve solo los picks pendientes con el boxscore de ESPN (partido, spread, total y props de jugador)
// Patas de combinadas de NBA: se leen del texto de la línea («Jugador Más 20.5 PTS (alt.)», «ATL@BOS: Total menos de 224.5»…) y se resuelven con el boxscore de ESPN.
function nbLegRes(l,g){
  if(!g)return null;const cmp=(v,L,over)=>v===L?'v':((over?v>L:v<L)?'w':'l'),mk=String(l.market||''),abs=Object.keys(g.sc);
  let m=mk.match(/^(.+?) (Más|Menos) ([\d.]+) (PTS|REB|AST|3PM|PRA)(?: \(alt\.\))?$/);
  if(m){const b=g.box[nz(m[1])];if(!b||b.min<=0)return 'v';const k={PTS:'pts',REB:'reb',AST:'ast','3PM':'tp'}[m[4]],v=m[4]==='PRA'?b.pts+b.reb+b.ast:b[k];return cmp(v,+m[3],m[2]==='Más')}
  const t=mk.indexOf(': ')>=0?mk.slice(mk.indexOf(': ')+2):mk;
  if((m=t.match(/^Gana (\w+)$/))&&abs.length===2){const o=abs.find(x=>x!==m[1]);return g.sc[m[1]]!=null&&g.sc[o]!=null?(g.sc[m[1]]>g.sc[o]?'w':'l'):null}
  if((m=t.match(/^Total (más|menos) de ([\d.]+)$/))&&abs.length===2)return cmp(g.sc[abs[0]]+g.sc[abs[1]],+m[2],m[1]==='más');
  if((m=t.match(/^(\w+) ([+-][\d.]+)$/))&&abs.length===2&&g.sc[m[1]]!=null){const o=abs.find(x=>x!==m[1]);return cmp(g.sc[m[1]]-g.sc[o]+(+m[2]),0,true)}
  return null}
async function nbSettleCombos(){
  const C=LS('combipicks',[]),P=C.filter(c=>!c.res&&!c.man&&!c.manual&&(c.legs||[]).length&&c.legs.every(l=>l.slug==='nba')),old=l=>Date.now()-new Date(l.ko).getTime()>3*36e5;
  const ids=[...new Set(P.flatMap(c=>c.legs.filter(l=>!l.res&&old(l)).map(l=>String(l.event))))];if(!ids.length)return 0;
  const G={};
  await pool(ids,3,async gid=>{
    const j=await nbj(NE+'summary?event='+gid),c=((j.header||{}).competitions||[])[0];
    if(!c||!(c.status&&c.status.type&&c.status.type.completed))return;
    const sc={};for(const x of c.competitors||[])sc[x.team.abbreviation]=+x.score;
    const box={};for(const t of (j.boxscore&&j.boxscore.players)||[]){const S=(t.statistics||[])[0];if(!S)continue;const lab=S.labels||[],ix=q=>lab.indexOf(q);
      for(const a of S.athletes||[]){const st=a.stats||[];if(!a.athlete)continue;box[nz(a.athlete.displayName)]={min:+st[ix('MIN')]||0,pts:+st[ix('PTS')]||0,reb:+st[ix('REB')]||0,ast:+st[ix('AST')]||0,tp:+String(st[ix('3PT')]||'0').split('-')[0]||0}}}
    G[gid]={sc,box}});
  let n=0,ch=false;
  for(const c of P){
    for(const l of c.legs){if(l.res)continue;const r=nbLegRes(l,G[String(l.event)]);if(r){l.res=r;ch=true}}   // cada línea guarda su resultado (✓ / ✗ / nula) aunque la combinada siga abierta
    const r=c.legs.map(l=>l.res);
    if(r.includes('l')){c.res='l';c.auto=true;n++;ch=true}else if(r.every(x=>x==='w')){c.res='w';c.auto=true;n++;ch=true}}   // basta una línea fallada para perderla; con una nula queda pendiente para revisión manual
  if(ch)SV('combipicks',C);return n}
async function nbAutoRes(manual){
  let cr=0;try{cr=await nbSettleCombos()}catch{}
  const P=NB.picks.filter(x=>!x.res&&x.gid&&x.meta);let n=0;
  if(cr&&typeof drawModel==='function')try{drawModel()}catch{}
  if(!P.length){if(manual)toast(cr?cr+' combinada'+(cr===1?'':'s')+' de NBA resuelta'+(cr===1?'':'s'):'No hay picks pendientes con datos para resolver');return}
  const ids=[...new Set(P.map(x=>x.gid))];
  await pool(ids,3,async gid=>{
    const j=await nbj(NE+'summary?event='+gid),c=((j.header||{}).competitions||[])[0];
    if(!c||!(c.status&&c.status.type&&c.status.type.completed))return;
    const sc={};for(const x of c.competitors||[])sc[x.team.abbreviation]=+x.score;
    const box={};for(const t of (j.boxscore&&j.boxscore.players)||[]){const S=(t.statistics||[])[0];if(!S)continue;const lab=S.labels||[],ix=q=>lab.indexOf(q);
      for(const a of S.athletes||[]){const st=a.stats||[];if(!a.athlete)continue;box[a.athlete.id]={min:+st[ix('MIN')]||0,pts:+st[ix('PTS')]||0,reb:+st[ix('REB')]||0,ast:+st[ix('AST')]||0,tp:+String(st[ix('3PT')]||'0').split('-')[0]||0}}}
    const abs=Object.keys(sc);
    for(const pk of P.filter(x=>x.gid===gid)){const m=pk.meta;let r=null;
      const cmp=(v,l,over)=>v===l?'v':((over?v>l:v<l)?'w':'l');
      if(m.t==='ml'&&abs.length===2){const o=abs.find(x=>x!==m.tm);if(sc[m.tm]!=null&&sc[o]!=null)r=sc[m.tm]>sc[o]?'w':'l'}
      else if(m.t==='sp'&&abs.length===2){const o=abs.find(x=>x!==m.tm);if(sc[m.tm]!=null&&sc[o]!=null)r=cmp(sc[m.tm]-sc[o]+m.line,0,true)}
      else if(m.t==='tot'&&abs.length===2)r=cmp(sc[abs[0]]+sc[abs[1]],m.line,m.side==='over');
      else if(m.t==='pr'){const b=box[m.pid];if(!b||b.min<=0)r='v';else{const v=m.stat==='pra'?b.pts+b.reb+b.ast:b[m.stat];r=cmp(v,m.line,m.side!=='Menos')}}
      if(r){pk.res=r;n++}}
  });
  if(n){SV('nbapicks',NB.picks);nbPicks()}
  if(manual)toast((n||cr)?(n?n+' picks':'')+(n&&cr?' y ':'')+(cr?cr+' combinada'+(cr===1?'':'s'):'')+' resuelto'+((n+cr)===1?'':'s'):'Aún no terminan los partidos de tus picks pendientes');
}
function nbPicks(target='#nbpk',statsOnly=false,noMenu=false){if(arguments.length===0&&typeof mdlTab!=='undefined'&&mdlTab==='nba'&&document.querySelector('#nbamodel-body'))setTimeout(drawModel,0);nbK();
  const P=NB.picks,D=P.filter(x=>x.res==='w'||x.res==='l'),pend=P.filter(x=>!x.res).length,nW=D.filter(x=>x.res==='w').length,nL=D.length-nW,nV=P.filter(x=>x.res==='v').length,tab=statsOnly?'res':(NB.tab||'all');
  const pr=a=>a.length?Math.round(100*a.reduce((t,x)=>t+x.p,0)/a.length):0,hit=a=>a.length?Math.round(100*a.filter(x=>x.res==='w').length/a.length):0;
  const row=(t,a)=>a.length?rwRow(t,a.filter(x=>x.res==='w').length,a.length,pr(a)):'';
  const brier=D.length?D.reduce((t,x)=>t+Math.pow(x.p-(x.res==='w'?1:0),2),0)/D.length:null,Dq=D.filter(x=>x.q),roi=Dq.reduce((t,x)=>t+(x.res==='w'?x.q-1:-1),0);
  const tabs=[['all','Todos',P.length],['p','Pendientes',pend],['w','Acertados',nW],['l','Fallados',nL]];if(nV)tabs.push(['v','Nulos',nV]);
  const menu=(statsOnly||noMenu)?'':`<div class="seg m model-filter-bar" role="tablist" aria-label="Filtros del Modelo NBA">${tabs.map(([k,t,n])=>`<button type="button" role="tab" aria-selected="${tab===k}" class="${tab===k?'on':''}" onclick="nbTab('${k}')"><span>${t}</span><b class="${k==='w'?'ok':k==='l'?'bad':k==='p'?'pending':''}">${n}</b></button>`).join('')}</div><button class="btn" onclick="nbAutoRes(true)">Actualizar resultados</button>`;
  const item=x=>{const B=(r,t)=>`<button class="btn s ${x.res===r?'on':''}" onclick="nbSetRes(${x.id},'${r}')">${t}</button>`;
    return `<div class="bet ${x.res==='w'?'is-win':x.res==='l'?'is-loss':x.res==='v'?'is-void':'is-pending'}"><div class="bet-h"><b>${esc(x.t)}</b><span class="st ${x.res||'p'}">${{w:'Acertó',l:'Falló',v:'Nulo'}[x.res]||'Pendiente'}</span></div><small>${x.d} · ${esc(x.st||'Pick')} · modelo ${Math.round(x.p*100)}%${x.q?' · cuota '+x.q:' · sin cuota real'}${x.sk?' · Stake '+x.sk+'/9':''}</small><div>${B('w','Acertó')}${B('l','Falló')}${B('v','Nulo')}<button class="btn s" onclick="nbSetRes(${x.id},null)">↺</button><button class="btn s" onclick="nbDel(${x.id})">Borrar</button></div></div>`};
  let body='';
  if(tab==='res'){
    const gap=hit(D)-pr(D),V=D.length<10?{t:'Aún sin conclusiones',d:'Faltan '+Math.max(0,30-D.length)+' picks resueltos para sacar conclusiones. Mientras tanto no cambies reglas por rachas.'}:gap>=-3?{t:'Acierta lo que promete',d:'Las probabilidades parecen razonables. Confírmalo con el ROI.'}:gap>=-8?{t:'Algo optimista',d:'Acierta un poco menos de lo que dice. Sé prudente con el stake.'}:{t:'Demasiado optimista',d:'Acierta bastante menos de lo que promete. No te fíes de sus probabilidades altas.'};
    const rec=[...D].reverse().slice(-12).map(x=>`<i class="dot ${x.res==='w'?'G':'P'}">${x.res==='w'?'G':'P'}</i>`).join('');
    const bk=[[0,.5,'Menos de 50%'],[.5,.6,'50-60%'],[.6,.7,'60-70%'],[.7,.8,'70-80%'],[.8,1.01,'80% o más']],kinds=[...new Set(D.map(x=>x.st||'Sin tipo'))].sort(),bands=[[1,3,'Stake bajo 1–3'],[4,6,'Stake medio 4–6'],[7,9,'Stake alto 7–9']];
    body=`<p class="status"><b>Cómo leer las barras:</b> el relleno es lo que realmente acertó; la marca negra es lo que el modelo prometía. Si el relleno llega a la marca o la pasa, el modelo cumple. El % de acierto solo no demuestra rentabilidad: mira también el ROI. Los picks se resuelven con el botón «Actualizar resultados».</p>
    <div class="card"><div class="vhero">${ringSvg(nW,nL)}<div><h2>${V.t}</h2><p>${V.d}</p></div></div>
    <div class="counts"><span><b class="ok">${nW}</b>acertó</span><span><b class="bad">${nL}</b>falló</span><span><b>${pend}</b>pendientes</span>${nV?`<span><b>${nV}</b>nulos</span>`:''}</div>
    <div class="prog" role="progressbar" aria-valuenow="${Math.min(30,D.length)}" aria-valuemin="0" aria-valuemax="30"><i style="width:${Math.min(100,Math.round(D.length/30*100))}%"></i></div><small>${Math.min(30,D.length)} de 30 picks resueltos para sacar conclusiones</small>${rec?`<div class="dots"><small>Últimos resultados (de más viejo a más nuevo)</small><br>${rec}</div>`:''}</div>
    <div class="tiles"><div class="tile"><small>Prometía</small><b>${D.length?pr(D)+'%':'—'}</b><span>probabilidad media</span></div><div class="tile"><small>Acertó</small><b>${D.length?hit(D)+'%':'—'}</b><span>${D.length?delta(hit(D),pr(D)):'sin datos aún'}</span></div><div class="tile"><small>Brier (menor es mejor)</small><b>${brier!=null?brier.toFixed(3):'—'}</b><span>0.25 equivale a adivinar</span></div><div class="tile"><small>ROI (con cuota)</small><b class="${roi>=0?'ok':'bad'}">${Dq.length?(100*roi/Dq.length).toFixed(1)+'%':'—'}</b><span>${Dq.length?(roi>=0?'+':'')+roi.toFixed(1)+' u · '+Dq.length+' picks':'registra picks con cuota'}</span></div></div>
    ${D.length?`<div class="card"><h2>Por probabilidad</h2><small>Si el modelo dice 60%, de cada 10 picks debería acertar unos 6.</small>${bk.map(([x,y,t])=>row(t,D.filter(k=>k.p>=x&&k.p<y))).join('')}</div>
    <div class="card"><h2>Por tipo de pick</h2><small>Partido, puntos, rebotes, asistencias, triples o PRA: dónde le va mejor y peor.</small>${kinds.map(k=>row(k,D.filter(x=>(x.st||'Sin tipo')===k))).join('')}</div>
    <div class="card"><h2>Por nivel de stake</h2>${bands.map(([a,b,t])=>row(t,D.filter(x=>x.sk>=a&&x.sk<=b))).join('')||''}<small>Si el stake alto no acierta más que el bajo, el stake no está aportando.</small></div>`:'<p class="status">Aún no hay picks resueltos. Registra picks con «＋ Registrar pick» y pulsa «Actualizar resultados» cuando terminen los partidos.</p>'}`;
  }else if(tab==='s'){
    const S=P.filter(x=>x.sk>=1&&x.sk<=9);
    body=`<div class="card stake-summary"><h2>Resultados por Stake</h2><p class="mut">Solo cuenta picks con stake guardado.</p>${S.length?[1,2,3,4,5,6,7,8,9].map(st=>{const a=S.filter(x=>x.sk===st);if(!a.length)return '';const done=a.filter(x=>x.res==='w'||x.res==='l'),w=done.filter(x=>x.res==='w').length,rate=done.length?Math.round(100*w/done.length):null,tp=[...new Set(a.map(x=>x.st||'Pick'))];
      return `<div class="stake-row"><div class="stake-head"><b>Stake ${st}/9</b><span>${done.length?w+' de '+done.length+' aciertos · '+rate+'%':'Sin resultados resueltos'}</span></div><div class="stake-track"><i style="width:${rate==null?0:rate}%"></i></div><small>${done.length-w} fallos · ${a.filter(x=>!x.res).length} pendientes</small><div class="stake-markets">${tp.map(m=>`<span>${esc(m)} <b>${a.filter(x=>(x.st||'Pick')===m&&x.res==='w').length}✓ / ${a.filter(x=>(x.st||'Pick')===m&&x.res==='l').length}✕</b></span>`).join('')}</div></div>`}).join(''):'<p class="mut">Todavía no hay picks con stake guardado.</p>'}</div>`;
  }else{
    const sel=tab==='all'?P:tab==='p'?P.filter(x=>!x.res):tab==='v'?P.filter(x=>x.res==='v'):P.filter(x=>x.res===tab),T={all:['Todos los picks','No hay picks registrados todavía.'],w:['Picks acertados','No hay picks acertados todavía.'],l:['Picks fallados','No hay picks fallados todavía.'],p:['Pendientes','No hay picks pendientes.'],v:['Picks nulos','No hay picks nulos.']}[tab];
    body=`<div class="card"><h2>${T[0]} <small>(${sel.length})</small></h2>${tab==='p'?'<small>Pulsa «Actualizar resultados» cuando terminen los partidos. Si un jugador no jugó, queda como nulo. ↺ devuelve a pendiente.</small>':'<small>Si algún resultado está mal, corrígelo con los botones de cada pick.</small>'}${sel.slice(0,40).map(item).join('')||`<p class="mut">${T[1]}</p>`}</div>`;
  }
  const el=typeof target==='string'?$(target):target;if(el)el.innerHTML=menu+body}
async function nbTest(){const o=$('#nbmsg');const R=[];const t=async(n,f)=>{try{R.push('✔ '+n+': '+await f())}catch(e){R.push('✘ '+n+': '+e.message)}o.textContent=R.join(' · ')};
  let tid,pid;await t('Calendario ESPN',async()=>{const j=await nbj(NE+'scoreboard');tid=((j.events||[])[0]||{competitions:[{competitors:[{team:{id:13}}]}]}).competitions[0].competitors[0].team.id;return (j.events||[]).length+' partidos'});
  await t('Plantilla',async()=>{const j=await nbj(NE+'teams/'+(tid||13)+'/roster'),A=(j.athletes||[]).flatMap(x=>x.items||[x]);pid=A[0]&&A[0].id;return A.length+' jugadores'});
  await t('Estadísticas por jugador',async()=>{const j=await nbj(NW+'athletes/'+pid+'/gamelog'),g=parseGL(j);if(g.length&&(g.every(x=>x.r[2]==null)||g.every(x=>x.r[4]==null)))throw new Error('No se encontraron las columnas de rebotes o triples en el gamelog de ESPN');if(!g.length)throw new Error('0 partidos; etiquetas: '+JSON.stringify((j.labels||j.names||[]).slice(0,8))+'; seasonTypes: '+(j.seasonTypes||[]).length);return g.length+' partidos leídos'});
  await t('Ratings de equipos (ESPN standings)',async()=>{const v=await nbRatings(true);if(!v)throw new Error('sin datos de standings');return Object.keys(v.t).length+' equipos · promedio de liga '+v.L.toFixed(1)+' pts'});
  await t('Líneas ESPN (gratis)',async()=>{const j=await nbj(NE+'scoreboard');let n=0;for(const e of j.events||[]){const c=e.competitions[0],tm=x=>c.competitors.find(y=>y.homeAway===x).team;if(espnLn(c,{ab:tm('home').abbreviation},{ab:tm('away').abbreviation}))n++}return n+' partidos con línea'});
  if(NC.keys.trim())await t('The Odds API',async()=>{const j=await nbo('events',{});return j.length+' partidos con cuotas'+(NB.cred!=null?' · créditos restantes: '+NB.cred:'')});
  if(NC.sgo)await t('Sports Game Odds',async()=>{const r=await fetch('https://api.sportsgameodds.com/v2/events?leagueID=NBA&limit=1&apiKey='+encodeURIComponent(NC.sgo));if(!r.ok)throw new Error(r.status);return 'responde'});
  if(NC.bdl)await t('balldontlie',async()=>{const r=await fetch('https://api.balldontlie.io/v1/teams',{headers:{Authorization:NC.bdl}});if(!r.ok)throw new Error(r.status);return 'responde'});
  if(NC.apisports)R.push('⚠ API-NBA: omitida de los pronósticos; tu plan solo permite temporadas históricas. No se usarán datos de 2024');
  await t('Bajas ESPN',async()=>Object.keys(await nbInj()).length+' jugadores con parte médico')}

const nzInj=s=>{s=String(s||'').toLowerCase();return /\bout\b|fuera/.test(s)?'out':/doubt/.test(s)?'doubt':/question|day|gtd|probable/.test(s)?'q':''};
async function nbInj(){const o={};try{const j=await nbj(NE+'injuries');for(const t of j.injuries||[])for(const x of t.injuries||[]){const s=nzInj(x.status);if(s&&x.athlete)o[nz(x.athlete.displayName)]={s,c:x.shortComment||x.status}}}catch{}return o}
function ns(name){const nn=nz(name);if(nn.length<5)return null;for(const ln of String(NC.news||'').split('\n')){if(!nz(ln).includes(nn))continue;const w=ln.toLowerCase(),c=ln.trim().slice(0,90);
  if(/\b(out|fuera|baja|descartad|ruled out|inactiv)/.test(w))return{s:'out',c};if(/doubt|dudoso/.test(w))return{s:'doubt',c};if(/question|day-to-day|gtd|duda|probable/.test(w))return{s:'q',c}}return null}
function gameCands(g){const m=gameModel(g);if(!m)return [];const od=(NB.od&&NB.od[g.id]&&NB.od[g.id].o)||{},C=[],fp=(a,b)=>a&&b&&a.q&&b.q?(1/a.q)/(1/a.q+1/b.q):null,add=(n,p,o,fair,meta)=>C.push({n,p:.5+(shr(p,9)-.5)*Math.min(1,.6/(NB.k||.75)),q:o?o.q:null,fair,meta}),mar=m.mar;
  const ln=g.ln||{},hw=od['h2h|'+nz(g.h.n)+'|'],aw=od['h2h|'+nz(g.a.n)+'|'],sh=od['spreads|'+nz(g.h.n)+'|']||(ln.sp!=null?{p:ln.sp,q:null}:null),sa=od['spreads|'+nz(g.a.n)+'|']||(ln.sp!=null?{p:-ln.sp,q:null}:null),ov=od['totals|over|']||(ln.ou!=null?{p:ln.ou,q:null}:null),un=od['totals|under|']||(ln.ou!=null?{p:ln.ou,q:null}:null);
  add('Gana '+g.h.ab,1-Phi(-mar/12),hw,fp(hw,aw),{t:'ml',tm:g.h.ab});add('Gana '+g.a.ab,Phi(-mar/12),aw,fp(aw,hw),{t:'ml',tm:g.a.ab});
  if(sh&&sa){add(g.h.ab+' '+(sh.p>0?'+':'')+sh.p,1-Phi((-sh.p-mar)/12),sh,fp(sh,sa),{t:'sp',tm:g.h.ab,line:sh.p});add(g.a.ab+' '+(sa.p>0?'+':'')+sa.p,1-Phi((mar-sa.p)/12),sa,fp(sa,sh),{t:'sp',tm:g.a.ab,line:sa.p})}
  if(ov&&un){add('Total más de '+ov.p,1-Phi((ov.p-m.tot)/17),ov,fp(ov,un),{t:'tot',side:'over',line:ov.p});add('Total menos de '+un.p,Phi((un.p-m.tot)/17),un,fp(un,ov),{t:'tot',side:'under',line:un.p})}
  return C}
const lect=g=>{const c=gameCands(g).filter(x=>/^Gana/.test(x.n)).sort((a,b)=>b.p-a.p)[0];return c?' · '+c.n+' '+Math.round(c.p*100)+'%':''};
async function llm(messages){let err='';
  if(cfg.gq){try{const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.gq},body:JSON.stringify({model:MODEL,temperature:0,max_completion_tokens:1800,messages})}),j=await r.json();if(r.ok&&j.choices)return j.choices[0].message.content;err='Groq: '+((j.error&&j.error.message)||r.status)}catch(e){err='Groq: '+e.message}}
  if(cfg.or){try{const r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.or,'HTTP-Referer':'https://github.com/','X-Title':'RadarPi'},body:JSON.stringify({model:'openrouter/free',temperature:0,max_tokens:1800,messages})}),j=await r.json();if(r.ok&&j.choices)return j.choices[0].message.content;err+=' OpenRouter: '+((j.error&&j.error.message)||r.status)}catch(e){err+=' OpenRouter: '+e.message}}
  throw new Error(err||'configura Groq u OpenRouter en Ajustes')}
async function nbAI(id){const g=NB.g.find(x=>x.id==id),box=$('#nbai'+id);box.hidden=false;box.style.whiteSpace='normal';box.innerHTML='<p class="mr-s">Analizando…</p>';
  const m=gameModel(g),R0=nbCands(g),best=R0.out[0]||null,lean=best?null:nbLean(g),pr=R0.out.find(c=>c.kind!=='Partido'&&(!best||c.k!==best.k)),
    A=best||lean,B=pr||((best&&best.kind!=='Partido')?null:(NC.lp?nbLeanProp(g):null));
  const sum=(c,l)=>c?{id:l,pick:c.n,prob_pct:Math.round(c.p*100),cuota:c.q,valor_pct:c.e!=null?Math.round(c.e*100):null,cuota_real:!!c.q,ultimos10:c.arr||null,stake:nbStake(c)}:null;
  const data={partido:g.a.n+' @ '+g.h.n,proyeccion:m?{[g.a.ab]:Math.round(m.ap),[g.h.ab]:Math.round(m.hp),total:+m.tot.toFixed(1)}:null,picks:[sum(A,'A'),sum(B,'B')].filter(Boolean),bajas:{[g.h.ab]:g.h.out||[],[g.a.ab]:g.a.out||[]},contexto:m?{descanso:{[g.h.ab]:m.rest.h.b2b?'back-to-back':(m.rest.h.n4>=2?'3 juegos en 4 noches':'normal'),[g.a.ab]:m.rest.a.b2b?'back-to-back':(m.rest.a.n4>=2?'3 juegos en 4 noches':'normal')},ratings_temporada:m.rt}:null,bajas_pegadas_por_usuario:String(NC.news||'').slice(0,1200)};
  if(!data.picks.length){box.innerHTML='<p class="mr-s">Este partido no tiene pick que analizar.</p>';return}
  try{const t=await llm([{role:'system',content:'Eres analista escéptico de apuestas NBA. Usa solo los datos recibidos; no inventes lesiones, rachas ni cuotas. Los picks A y B ya los eligió la app con reglas fijas: no los cambies ni propongas otros. Para cada uno decide "apostar" o "no_apostar" (no_apostar solo con un motivo concreto en los datos: bajas, pocos juegos, sin cuota real, línea dudosa) y da una razón de máximo 25 palabras. Añade hasta 2 riesgos y hasta 2 cosas por verificar, de máximo 12 palabras cada una. Responde SOLO con JSON válido, sin texto fuera de él: {"A":{"decision":"apostar|no_apostar","razon":""},"B":{"decision":"apostar|no_apostar","razon":""},"riesgos":[],"verificar":[]}'},{role:'user',content:JSON.stringify(data)}]);
    let j=null;try{j=JSON.parse((t.match(/\{[\s\S]*\}/)||[''])[0])}catch{}
    if(!j){box.innerHTML='<details open class="afd"><summary><b>✦ Veredicto IA</b><small>Tocar para recoger</small></summary><p class="mr-s">'+esc(String(t).slice(0,500))+'</p></details>';return}
    const dec=d=>d==='apostar'?'<span class="chip2 ok">APOSTAR</span>':'<span class="chip2 bad">NO APOSTAR</span>',
      blk=(c,l,lab)=>c&&j[l]?`<div class="stake-row"><small class="tkl">${lab}</small><div class="stake-head"><b>${esc(c.n)}</b>${dec(j[l].decision)}</div><p class="mut">${esc(String(j[l].razon||'').slice(0,220))}</p></div>`:'',
      ls=(a,t)=>Array.isArray(a)&&a.length?`<p class="mr-s"><b>${t}:</b> ${a.slice(0,2).map(x=>esc(String(x).slice(0,100))).join(' · ')}</p>`:'';
    box.innerHTML='<details open class="afd"><summary><b>✦ Veredicto IA</b><small>Tocar para recoger</small></summary>'+blk(A,'A',A&&A.kind==='Partido'?'PICK DE PARTIDO':'PICK')+blk(B,'B','PICK DE JUGADOR')+ls(j.riesgos,'Riesgos')+ls(j.verificar,'Verifica antes de apostar')+'<p class="mr-s">Es una validación sobre los datos del modelo, no una garantía.</p></details>'
  }catch(e){box.innerHTML='<p class="bad">Error de IA: '+esc(e.message)+'</p>'}}
window.nbCombiSource=async say=>{if(!NC.keys.trim())throw new Error('necesita llave de The Odds API (Ajustes → Fuentes y ajustes de NBA)');if(!NB.g.length||!NB.od){say&&say('NBA: escaneando…');await nbScan()}if(!NB.od)throw new Error('sin cuotas reales de NBA');
  // Líneas ya registradas como pick individual de NBA y pendientes: Combi no las vuelve a ofrecer (si se pierde la línea, se perderían dos apuestas por lo mismo y la muestra contaría doble).
  NB.dupSet=new Set();const dup=(g,p,st)=>{if(NC.dup)return false;const hit=NB.picks.some(k=>!k.res&&String(k.gid)===String(g.id)&&k.meta&&k.meta.pid===p.id&&k.meta.stat===st);if(hit)NB.dupSet.add(g.id+'|'+p.id+'|'+st);return hit};
  NB.altN=0;return NB.g.map(g=>{const m=[],q={},fc={},put=(n,p,qq,fair)=>{if(!qq)return;m.push([n,p]);q[n]=qq;if(fair)fc[n]=fair};
    const gtP=nbGate('Partido','');if(!(gtP&&gtP.block))gameCands(g).forEach(c=>put(g.a.ab+'@'+g.h.ab+': '+c.n,c.p,c.q,c.fair));
    [g.h,g.a].forEach(s=>s.pl.forEach(p=>Object.keys(STX).forEach(st=>{if(dup(g,p,st))return;const o=nbPropOpts(g,p,st);if(!o||!o.real)return;const a=o.ov.q,b=o.un.q,pf=a&&b?[(1/a)/(1/a+1/b),(1/b)/(1/a+1/b)]:[null,null];[o.ov,o.un].forEach((x,i)=>{const gt=nbGate(STX[st][0],x.name);if(gt&&gt.block)return;if(!nbHrOK(o.P.a.slice(0,10),o.L,x.name))return;put(p.n+' '+x.name+' '+o.L+' '+STX[st][0],Math.max(.05,Math.min(.95,(pf[i]==null?x.pr:nbMW()*x.pr+(1-nbMW())*pf[i])+nbCal(STX[st][0],x.name,false))),x.q,pf[i])})})));
    // Líneas alternativas (si «Incluir líneas alternativas» está activo): Combi puede elegir una línea más baja de «Más» o más alta de «Menos»,
    // con cuota menor pero más probable. La referencia de mercado se calcula ajustando la media del modelo para que coincida con el mercado en la línea principal.
    if(NC.alt){const od=NB.od&&NB.od[g.id]&&NB.od[g.id].o;if(od){const AM={pts:'player_points_alternate',reb:'player_rebounds_alternate',ast:'player_assists_alternate',tp:'player_threes_alternate'};
      [g.h,g.a].forEach(s=>s.pl.forEach(p=>Object.keys(AM).forEach(st=>{
        if(dup(g,p,st))return;const pre=AM[st]+'|'+nz(p.n)+'|',ks=Object.keys(od).filter(k=>k.startsWith(pre+'Over@')||k.startsWith(pre+'Under@'));if(!ks.length)return;
        const o=nbPropOpts(g,p,st);if(!o||!o.real||!o.ov.q||!o.un.q)return;
        const PA=nbAnchorPA(o);if(!PA)return;const lines=new Set(ks.map(k=>od[k].p)),gM=nbGate(STX[st][0],'Más',true),gm=nbGate(STX[st][0],'Menos',true);
        lines.forEach(L=>{if(L==null||L===o.L)return;
          const ov=od[pre+'Over@'+L],un=od[pre+'Under@'+L],rO=pOver(PA,L);
          if(ov&&ov.q&&!(gM&&gM.block)&&nbHrOK(o.P.a.slice(0,10),L,'Más')){put(p.n+' Más '+L+' '+STX[st][0]+' (alt.)',Math.max(.05,Math.min(.95,nbAW(st)*pMas(pOver(o.P,L))+(1-nbAW(st))*rO+nbCal(STX[st][0],'Más',true))),ov.q,rO);NB.altN++}
          if(un&&un.q&&!(gm&&gm.block)&&nbHrOK(o.P.a.slice(0,10),L,'Menos')){put(p.n+' Menos '+L+' '+STX[st][0]+' (alt.)',Math.max(.05,Math.min(.95,nbAW(st)*(1-pOver(o.P,L))+(1-nbAW(st))*(1-rO)+nbCal(STX[st][0],'Menos',true))),un.q,1-rO);NB.altN++}})})))}}
    return{nba:true,ev:g.id,slug:'nba',liga:'NBA',h:g.h.ab,w:g.a.ab,m:g.a.ab+' @ '+g.h.ab,hora:new Date(g.date).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'}),ko:g.date,hid:g.h.id,wid:g.a.id,casa:'The Odds API (EE. UU.)',p:[],A:{n:12},B:{n:12},mod:{m,fc},q}})};
// El escaneo de NBA que hace Combi es silencioso: guarda los datos pero no pinta nada en la pestaña NBA
const _nbCS=window.nbCombiSource;
window.nbCombiSource=async say=>{
  const had=!!(NB.g.length&&NB.od),ids=['#nbres','#nbmsg','#nbpk'],hold=ids.map(s=>{const e=$(s);return e?e.innerHTML:null});
  try{return await _nbCS(say)}
  finally{if(!had)ids.forEach((s,i)=>{const e=$(s);if(e&&hold[i]!==null){e.innerHTML=hold[i]}})}
};
function nbInit(){$('#nba-root').innerHTML=`<div class="combo-page-head"><div class="combo-page-icon">🏀</div><div><h2>NBA</h2><p>Props de jugadores y partidos con fuentes gratis.</p></div></div>
<div class="card"><div class="seg m" id="nbday"><button class="${NC.day?'':'on'}" onclick="NC.day=0;nbSet()">Hoy</button><button class="${NC.day?'on':''}" onclick="NC.day=1;nbSet()">Mañana</button></div>
<div class="tools"><button class="btn" id="nbgo" onclick="nbScan(false)">Escanear NBA</button><button class="btn s" onclick="nbTest()">Probar fuentes</button></div><button class="btn s" id="nbhunt" type="button" style="width:100%;min-height:46px;margin:10px 0 0" onclick="nbScan(true)">Buscar el mejor pick NBA</button><p class="status" id="nbmsg" role="status"></p></div>
<details class="card cfgbox"><summary>Bajas de última hora (opcional)</summary><label>Si te enteras de una baja que ESPN aún no marca, escríbela aquí: nombre completo + OUT o Duda (una por línea)<textarea rows="5" onchange="NC.news=this.value;nbSet()">${esc(NC.news)}</textarea></label><p class="status">No es obligatorio: las bajas oficiales de ESPN se leen solas. Lo que escribas aquí se aplica en el próximo escaneo.</p></details><div id="nbres"></div><div id="nbpk"></div>`;nbPicks();nbInitGeneralSettings()}
function nbInitGeneralSettings(){
  const fields={ 'nba-keys-general': 'keys', 'nba-sgo-general':'sgo', 'nba-apisports-general':'apisports', 'nba-bdl-general':'bdl', 'nba-games-general':'games', 'nba-per-general':'per' };
  Object.entries(fields).forEach(([id,key])=>{const e=document.getElementById(id);if(!e)return;e.value=NC[key]??'';e.addEventListener('change',()=>{if(key==='games')NC[key]=Math.max(1,Math.min(10,+e.value||3));else if(key==='per')NC[key]=Math.max(3,Math.min(12,+e.value||8));else NC[key]=e.value;nbSet();});});
  [['nba-mw-general','mw',50],['nba-me-general','me',3],['nba-hr-general','hr',50]].forEach(([id,k,d])=>{const e=document.getElementById(id);if(!e)return;e.value=NC[k]!=null&&NC[k]!==''?NC[k]:d;e.addEventListener('change',()=>{NC[k]=e.value===''?d:+e.value;nbSet();nbDraw()})});
  const bk=document.getElementById('nba-bk-general');if(bk){bk.value=NC.bk||'med';bk.addEventListener('change',()=>{NC.bk=bk.value;nbSet();toast('Vuelve a escanear NBA para usar el nuevo precio de referencia.',4000)})}
  [['nba-alt-general','alt'],['nba-lp-general','lp'],['nba-blk-general','blk'],['nba-dup-general','dup']].forEach(([id,k])=>{const e=document.getElementById(id);if(!e)return;e.checked=!!NC[k];e.addEventListener('change',()=>{NC[k]=e.checked;nbSet();if(k==='lp'||k==='ng')nbDraw()})});
  const save=document.getElementById('nba-settings-save');if(save)save.onclick=()=>{nbSet();const status=document.getElementById('nba-settings-status');if(status)status.textContent='Ajustes NBA guardados en este navegador.';};
}
function nbSet(){SV('nbcfg',NC);document.querySelectorAll('#nbday button').forEach((b,i)=>b.classList.toggle('on',i===NC.day))}
nbInit();nbAutoRes(false).catch(()=>{});
Object.assign(window,{NB,NC,nbScan,nbCard,nbTest,nbLog,nbTab,nbPicks,nbSetRes,nbDel,nbAutoRes,nbSet,nbDraw,nbAI,nbStat,nbSort,nbTabG,nbCands});
})();
