/* ===== Alertas de «stake muy bueno» (fútbol, NBA, combinadas y descanso) =====
   Cuando un escaneo deja un pick que cumple la ventaja y la probabilidad mínimas, avisa con aviso en pantalla, sonido, vibración
   y notificación del sistema (si diste permiso). Cada pick avisa una sola vez por día.
   Importante: una app web no puede escanear con el celular bloqueado o la app cerrada; para eso hace falta un servidor. */
const AL=Object.assign({on:false,edge:.08,p:.60},LS('alertcfg',{}));
const alSave=()=>SV('alertcfg',AL);
function alSeen(){const s=LS('alertseen',null);return s&&s.d===today()?s:{d:today(),k:{}}}
function alFire(items,sport){
  if(!AL.on||!items.length)return;
  const S=alSeen(),fresh=items.filter(x=>!S.k[sport+'|'+x.key]);if(!fresh.length)return;
  fresh.forEach(x=>S.k[sport+'|'+x.key]=1);SV('alertseen',S);
  const title='⭐ '+(fresh.length===1?'Stake muy bueno':fresh.length+' stakes muy buenos')+' · '+sport,body=fresh.slice(0,3).map(x=>x.body).join('\n');
  toast(title+': '+fresh[0].body+(fresh.length>1?' (+'+(fresh.length-1)+')':''),9000);
  try{navigator.vibrate&&navigator.vibrate([200,100,200,100,200])}catch{}
  try{beep()}catch{}
  try{document.title='('+fresh.length+') Radar de patrones'}catch{}
  if('Notification' in window&&Notification.permission==='granted'){
    const opt={body,tag:'radarpi-'+sport};
    (navigator.serviceWorker&&navigator.serviceWorker.getRegistration?navigator.serviceWorker.getRegistration():Promise.resolve(null))
      .then(r=>r&&r.showNotification?r.showNotification(title,opt):new Notification(title,opt)).catch(()=>{try{new Notification(title,opt)}catch{}});
  }
}
const alOK=(p,e)=>p>=AL.p&&e>=AL.edge;
function alertFootball(){
  if(!AL.on||typeof R==='undefined'||!R)return;
  alFire(R.map(r=>{const b=bestOf(r);return b&&b.q&&alOK(b.p,b.e)?{key:(r.ev||r.h+r.w)+':'+b.n,body:`${r.h} vs ${r.w} · ${b.n} @${(+b.q).toFixed(2)} (${Math.round(b.p*100)}% · +${Math.round(b.e*100)}%)`}:null}).filter(Boolean),'Fútbol');
}
function alertNBA(){
  if(!AL.on||!window.NB||!NB.g||!NB.g.length||typeof nbCands!=='function')return;
  const items=[];NB.g.forEach(g=>{try{nbCands(g).out.forEach(c=>{if(c.q&&alOK(c.p,c.e))items.push({key:g.id+':'+c.k,body:`${c.full} @${(+c.q).toFixed(2)} (${Math.round(c.p*100)}% · +${Math.round(c.e*100)}%)`})})}catch{}});
  alFire(items,'NBA');
}
function alertCombi(){
  if(!AL.on||!COMBI_CURRENT||!COMBI_CURRENT.length)return;
  alFire(COMBI_CURRENT.filter(c=>(c.stakeFinal||1)>=2&&c.e>=AL.edge).map(c=>({key:c.legs.map(l=>l.event+l.b.n).sort().join('|'),body:`Combinada de ${c.legs.length} líneas @${c.q.toFixed(2)} (${Math.round(c.p*100)}% · +${Math.round(c.e*100)}%)`})),'Combi');
}
// Ganchos: se ejecutan después de cada escaneo sin tocar el resto del código
(function(){
  try{const f=afterScan;afterScan=function(){const r=f.apply(this,arguments);try{alertFootball()}catch{}return r}}catch{}
  try{const f=comboHtml;comboHtml=function(){const h=f.apply(this,arguments);try{alertCombi()}catch{}return h}}catch{}
  const on=document.getElementById('al-on'),ed=document.getElementById('al-edge'),pp=document.getElementById('al-p'),ts=document.getElementById('al-test');
  if(!on)return;
  on.checked=!!AL.on;ed.value=Math.round(AL.edge*100);pp.value=Math.round(AL.p*100);
  on.addEventListener('change',async()=>{
    AL.on=on.checked;alSave();
    if(AL.on&&'Notification' in window&&Notification.permission==='default'){try{await Notification.requestPermission()}catch{}}
    if(AL.on&&'Notification' in window&&Notification.permission==='denied')toast('Las notificaciones del sistema están bloqueadas; solo habrá aviso en pantalla, sonido y vibración.',5000);
  });
  ed.addEventListener('change',()=>{AL.edge=Math.max(.03,Math.min(.4,(+ed.value||8)/100));alSave()});
  pp.addEventListener('change',()=>{AL.p=Math.max(.5,Math.min(.9,(+pp.value||60)/100));alSave()});
  ts.addEventListener('click',()=>{const w=AL.on;AL.on=true;const S=LS('alertseen',null);alFire([{key:'prueba'+Date.now(),body:'Así se verá un aviso de stake muy bueno.'}],'Prueba');AL.on=w})
})();
