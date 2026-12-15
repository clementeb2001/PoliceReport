'use strict';
const $=id=>document.getElementById(id);
const defaults=[
['Vérification d’identité','Il a été procédé à une vérification de l’identité de {{personne}} à {{lieu}}, le {{date}} à {{heure}}. L’identité a été vérifiée au moyen de {{document}}. Résultat : {{résultat}}.'],
['Arrivée sur les lieux','Le {{date}} à {{heure}}, nous sommes arrivés à {{lieu}}. Situation constatée : {{observations}}.'],
['Saisie','Le {{date}} à {{heure}}, à {{lieu}}, il a été procédé à la saisie de {{objet}} auprès de {{personne}}. Motif : {{motif}}. État et description : {{description}}. Destination : {{destination}}.'],
['Audition','Le {{date}} à {{heure}}, à {{lieu}}, {{personne}} a déclaré ce qui suit : {{déclaration}}.'],
['Remise d’un objet','Le {{date}} à {{heure}}, {{objet}} a été remis à {{personne}} à {{lieu}}. Modalités : {{modalités}}.'],
['Contact avec une autorité','Le {{date}} à {{heure}}, nous avons pris contact avec {{autorité}} concernant {{objet}}. Instructions reçues : {{instructions}}.'],
['Constatations','À {{lieu}}, le {{date}} à {{heure}}, les constatations suivantes ont été effectuées : {{observations}}.'],
['Notification','Le {{date}} à {{heure}}, à {{lieu}}, {{personne}} a reçu la notification suivante : {{notification}}. Réaction : {{réaction}}.'],
['Transport','Le {{date}} à {{heure}}, {{personne}} a été transportée de {{départ}} à {{destination}}. Modalités : {{modalités}}.'],
['Chronologie libre','Le {{date}} à {{heure}}, à {{lieu}}, {{événement}}.']
].map(([title,body],i)=>({id:'base-'+i,title,body}));
const key='policereport.templates.v1'; let templates=defaults, people=[], sections=[], editing=null;
function valid(t){return t&&typeof t.title==='string'&&t.title.trim()&&typeof t.body==='string'&&t.body.trim()&&t.title.length<=100&&t.body.length<=30000}
try {const saved=JSON.parse(localStorage.getItem(key)); if(Array.isArray(saved)&&saved.every(valid))templates=saved;}catch{}
const uid=()=>crypto.randomUUID();
function el(tag,text,cls){let n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,cls='secondary'){let b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
function field(label,value,fn){let l=el('label',label),i=el('input');i.value=value||'';i.oninput=()=>fn(i.value);l.append(i);return l}
function fields(body){return [...new Set([...body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map(m=>m[1].trim()))]}
function save(){try{localStorage.setItem(key,JSON.stringify(templates));}catch{$('status').textContent='Enregistrement local indisponible.'}renderTemplates()}
function renderPeople(){let box=$('people');box.replaceChildren();if(!people.length)box.append(el('p','Aucune personne renseignée.'));people.forEach((p,i)=>{let c=el('div',undefined,'item');c.append(field('Personne '+(i+1),p.name,v=>{p.name=v;renderPreview();document.querySelectorAll('select[data-person]').forEach(s=>{for(const o of s.options)if(o.value===p.id)o.textContent=v||'Personne sans nom'})}),button('Supprimer',()=>{people=people.filter(x=>x!==p);renderPeople();renderSections()},'danger'));box.append(c)})}
function renderTemplates(){let box=$('templates'),q=$('search').value.toLowerCase();box.replaceChildren();templates.filter(t=>(t.title+' '+t.body).toLowerCase().includes(q)).forEach(t=>{let c=el('div',undefined,'item'),h=el('div',undefined,'heading');h.append(el('strong',t.title),button('+ Ajouter',()=>{sections.push({id:uid(),title:t.title,body:t.body,values:{},persons:{}});renderSections()},''));c.append(h,button('Modifier',()=>openEditor(t)),document.createTextNode(' '),button('Supprimer',()=>{if(confirm('Supprimer ce modèle ?')){templates=templates.filter(x=>x!==t);save()}},'danger'));box.append(c)})}
function renderSections(){let box=$('sections');box.replaceChildren();if(!sections.length)box.append(el('p','Choisissez un modèle dans la bibliothèque.'));sections.forEach((s,i)=>{let c=el('div',undefined,'item'),h=el('div',undefined,'heading'),up=button('↑',()=>move(i,-1)),down=button('↓',()=>move(i,1));up.disabled=!i;down.disabled=i===sections.length-1;h.append(el('strong',(i+1)+'. '+s.title),up,down,button('Retirer',()=>{sections.splice(i,1);renderSections()},'danger'));c.append(h);fields(s.body).forEach(f=>{if(f.toLowerCase()==='personne'&&people.length){let l=el('label','Personne enregistrée'),sel=el('select');sel.dataset.person='';sel.append(new Option('Saisie manuelle',''));people.forEach(p=>sel.append(new Option(p.name||'Personne sans nom',p.id)));sel.value=s.persons[f]||'';sel.onchange=()=>{s.persons[f]=sel.value;renderSections()};l.append(sel);c.append(l)}if(!people.some(p=>p.id===s.persons[f]))c.append(field(f,s.values[f],v=>{s.values[f]=v;renderPreview()}))});box.append(c)});renderPreview()}
function move(i,d){let target=i+d;if(target<0||target>=sections.length)return;[sections[i],sections[target]]=[sections[target],sections[i]];renderSections()}
function renderPreview(){let missing=0;let result=sections.map(s=>s.body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(_,raw)=>{let f=raw.trim(),p=people.find(x=>x.id===s.persons[f]),v=(p?p.name:s.values[f])||'';if(!v.trim()){missing++;return '[À compléter : '+f+']'}return v})).join('\n\n');$('preview').textContent=result||'Votre texte apparaîtra ici.';$('checks').textContent=missing?missing+' champ(s) manquant(s)':sections.length?'Champs complétés':'Aucun passage';$('copy').disabled=$('download').disabled=!sections.length||missing>0;return result}
function openEditor(t){editing=t||null;$('title').value=t?.title||'';$('body').value=t?.body||'';$('editor').showModal()}
$('template-form').onsubmit=e=>{e.preventDefault();let t={id:editing?.id||uid(),title:$('title').value.trim(),body:$('body').value.trim()};if(!valid(t))return;templates=editing?templates.map(x=>x===editing?t:x):[...templates,t];save();$('editor').close()};
$('cancel').onclick=()=>$('editor').close();$('new-template').onclick=()=>openEditor(null);$('add-person').onclick=()=>{people.push({id:uid(),name:''});renderPeople();renderSections()};$('search').oninput=renderTemplates;
$('reset').onclick=()=>{if(!sections.length&&!people.length||confirm('Effacer le rapport et les personnes de cette session ?')){people=[];sections=[];renderPeople();renderSections()}};
function download(name,data,type){let url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(renderPreview());$('status').textContent='Texte copié.'}catch{$('status').textContent='Copie indisponible. Sélectionnez le texte manuellement.'}};
$('download').onclick=()=>download('rapport-fictif.txt',renderPreview(),'text/plain;charset=utf-8');$('export').onclick=()=>download('models-police-report.json',JSON.stringify(templates,null,2),'application/json');
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{let f=$('file').files[0];if(!f||f.size>1000000)throw Error();let a=JSON.parse(await f.text());if(!Array.isArray(a)||a.length>200||!a.every(valid))throw Error();templates=[...templates,...a.map(t=>({id:uid(),title:t.title,body:t.body}))];save();$('status').textContent='Modèles importés.'}catch{$('status').textContent='Fichier JSON invalide.'}$('file').value=''};
renderPeople();renderTemplates();renderSections();
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='Cache hors ligne prêt'}).catch(()=>{$('offline').textContent='Mode local · cache indisponible'})}
