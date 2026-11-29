/* ===== Copia automática + recordatorio de guardar una copia fuera de la app =====
   Cada 3 días (al abrir) guarda una copia interna en IndexedDB (las últimas 4). Protege contra errores o datos dañados,
   pero vive en el mismo navegador: si borras los datos del sitio también se pierde. Por eso avisa cada 7 días de guardar una copia afuera
   (botón «Compartir» → Drive, WhatsApp, correo…). No incluye llaves de API ni cachés. */
function rbOpen(){return new Promise((ok,no)=>{try{const r=indexedDB.open('radarpi-respaldo',1);r.onupgradeneeded=()=>r.result.createObjectStore('snap',{keyPath:'t'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}})}
async function rbAll(){const db=await rbOpen();return new Promise((ok,no)=>{const q=db.transaction('snap','readonly').objectStore('snap').getAll();q.onsuccess=()=>ok((q.result||[]).sort((a,b)=>b.t-a.t));q.onerror=()=>no(q.error)})}
function rbPayload(){
  const storage={};
  for(const k of BACKUP_KEYS){let v=localStorage.getItem(k);if(v===null)continue;
    if(k==='cfg'){try{const c=JSON.parse(v);SECRETS.forEach(x=>{c[x]=''});v=JSON.stringify(c)}catch{continue}}
    if(k==='nbcfg'){try{const c=JSON.parse(v);NB_SECRETS.forEach(x=>{c[x]=''});v=JSON.stringify(c)}catch{continue}}
    storage[k]=v}
  return{app:'Radar de patrones',format:3,createdAt:new Date().toISOString(),note:'Copia automática. No incluye llaves de API ni cachés.',storage};
}
async function rbSnap(){
  const p=rbPayload(),db=await rbOpen(),all=await rbAll();
  await new Promise((ok,no)=>{const tx=db.transaction('snap','readwrite'),st=tx.objectStore('snap');
    st.put({t:Date.now(),json:JSON.stringify(p),n:{picks:(LS('picks',[])||[]).length,nba:(LS('nbapicks',[])||[]).length,combi:(LS('combipicks',[])||[]).length}});
    all.slice(3).forEach(x=>st.delete(x.t));tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});
}
const rbDate=t=>new Date(t).toLocaleDateString('es',{day:'numeric',month:'short'});
async function rbDraw(){
  const msg=document.getElementById('backupMsg');if(!msg)return;
  let box=document.getElementById('rbBox');if(!box){box=document.createElement('div');box.id='rbBox';box.className='rb-box';msg.insertAdjacentElement('afterend',box)}
  let L=[];try{L=await rbAll()}catch{}
  const dl=LS('rb_dl',0),old=dl&&(Date.now()-dl)>7*864e5;
  box.innerHTML=`<p class="status"><b>Copia automática:</b> ${L.length?`última el ${rbDate(L[0].t)} (${L[0].n.picks} fútbol · ${L[0].n.nba} NBA · ${L[0].n.combi} Combi), se guardan las últimas ${L.length}.`:'todavía no hay.'}<br><b>Copia guardada afuera:</b> ${dl?(old?'<span class="bad">hace más de 7 días</span>':'el '+rbDate(dl)):'<span class="bad">nunca desde esta versión</span>'}.</p>`
   +`<div class="tools"><button class="btn s" type="button" id="rbShare">Compartir copia (Drive, WhatsApp…)</button><button class="btn s" type="button" id="rbRest" ${L.length?'':'disabled'}>Restaurar la última automática</button></div><p class="status">La copia automática vive en este mismo navegador: si borras los datos del sitio, también se pierde. Guarda una afuera con «Compartir».</p>`;
  document.getElementById('rbShare').onclick=rbShare;document.getElementById('rbRest').onclick=rbRestore;
}
async function rbShare(){
  let L=[];try{L=await rbAll()}catch{}
  const json=L.length?L[0].json:JSON.stringify(rbPayload()),f=new File([json],'radarpi-copia-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'});
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Copia de RadarPi'});SV('rb_dl',Date.now());rbDraw();return}}catch(e){if(e&&e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();SV('rb_dl',Date.now());rbDraw();
}
async function rbRestore(){
  let L=[];try{L=await rbAll()}catch{}if(!L.length)return;
  const inp=document.getElementById('backupFile');if(!inp)return;
  const dt=new DataTransfer();dt.items.add(new File([L[0].json],'copia-automatica.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));
}
async function rbTick(){
  try{
    const now=Date.now();if(!LS('rb_first',0))SV('rb_first',now);
    if(now-LS('rb_last',0)>3*864e5){await rbSnap();SV('rb_last',now)}
    const ref=LS('rb_dl',0)||LS('rb_first',0);
    if(now-ref>7*864e5&&now-LS('rb_nag',0)>864e5){SV('rb_nag',now);toast('💾 Hace más de 7 días que no guardas una copia fuera de la app: Ajustes → Copia de seguridad → Compartir.',9000)}
  }catch{}
  rbDraw();
}
(function(){
  const b=document.getElementById('backupOut');if(b)b.addEventListener('click',()=>{SV('rb_dl',Date.now());setTimeout(rbDraw,600)});
  setTimeout(rbTick,4000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(rbTick,1500)});
})();
