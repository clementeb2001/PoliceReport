'use strict';
const $=id=>document.getElementById(id);
const frDefaults=[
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
const deDefaults=[
['Identitätsüberprüfung','Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} die Identität von {{Person}} überprüft. Der Identitätsnachweis erfolgte anhand von {{Dokument}}. Ergebnis: {{Ergebnis}}.'],
['Eintreffen am Einsatzort','Am {{Datum}} um {{Uhrzeit}} trafen wir in {{Ort}} ein. Vorgefundene Situation: {{Beobachtungen}}.'],
['Beschlagnahmung','Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} bei {{Person}} folgender Gegenstand beschlagnahmt: {{Gegenstand}}. Grund: {{Grund}}. Zustand und Beschreibung: {{Beschreibung}}. Verbleib: {{Verbleib}}.'],
['Anhörung','Am {{Datum}} um {{Uhrzeit}} erklärte {{Person}} in {{Ort}} Folgendes: {{Aussage}}.'],
['Übergabe eines Gegenstandes','Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} folgender Gegenstand an {{Person}} übergeben: {{Gegenstand}}. Modalitäten: {{Modalitäten}}.'],
['Kontakt mit einer Behörde','Am {{Datum}} um {{Uhrzeit}} nahmen wir bezüglich {{Gegenstand}} Kontakt mit {{Behörde}} auf. Erhaltene Anweisungen: {{Anweisungen}}.'],
['Feststellungen','Am {{Datum}} um {{Uhrzeit}} wurden in {{Ort}} folgende Feststellungen getroffen: {{Beobachtungen}}.'],
['Mitteilung','Am {{Datum}} um {{Uhrzeit}} erhielt {{Person}} in {{Ort}} folgende Mitteilung: {{Mitteilung}}. Reaktion: {{Reaktion}}.'],
['Transport','Am {{Datum}} um {{Uhrzeit}} wurde {{Person}} von {{Abfahrt}} nach {{Ziel}} transportiert. Modalitäten: {{Modalitäten}}.'],
['Freier chronologischer Eintrag','Am {{Datum}} um {{Uhrzeit}} ereignete sich in {{Ort}} Folgendes: {{Ereignis}}.']
].map(([title,body],i)=>({id:'de-base-'+i,title,body}));
const translations={
'Assistant de rédaction · Version 1':'Protokollassistent · Version 1',
'Mode local':'Lokale Verarbeitung',
'Prototype de démonstration.':'Demonstrationsprototyp.',
'Données fictives uniquement. Les modèles ne sont pas validés pour un usage professionnel.':'Nur fiktive Daten. Die Vorlagen sind nicht für den dienstlichen Einsatz geprüft.',
'1 · Personnes':'1 · Personen', '2 · Bibliothèque':'2 · Textbausteine', '3 · Rapport':'3 · Protokoll', '4 · Aperçu':'4 · Vorschau',
'+ Ajouter':'+ Hinzufügen', '+ Modèle':'+ Vorlage', 'Nouveau rapport':'Neues Protokoll',
'Réutilisez une personne dans les différents passages du rapport.':'Verwende Personen in mehreren Abschnitten des Protokolls.',
'Importer JSON':'JSON importieren','Exporter les modèles':'Vorlagen exportieren',
'Ajoutez les passages réellement nécessaires et complétez les champs.':'Füge die benötigten Abschnitte hinzu und ergänze die Eingabefelder.',
'Copier le texte':'Text kopieren','Exporter TXT':'TXT exportieren',
'Modifier le modèle':'Vorlage bearbeiten','Titre':'Titel','Texte':'Text',
"Utilisez des champs comme {{personne}}, {{lieu}}, {{date}}. Aucun fait n'est ajouté automatiquement.":"Verwende Felder wie {{Person}}, {{Ort}}, {{Datum}}. Es werden keine Tatsachen automatisch ergänzt.",
'Enregistrer':'Speichern','Annuler':'Abbrechen',
'Traitement dans le navigateur · Les données du rapport restent en mémoire pendant la session. Seuls les modèles personnalisés sont enregistrés localement.':'Verarbeitung im Browser · Protokolldaten bleiben während der Sitzung im Arbeitsspeicher. Nur eigene Vorlagen werden lokal gespeichert.',
'Enregistrement local indisponible.':'Lokales Speichern nicht verfügbar.',
'Aucune personne renseignée.':'Keine Personen erfasst.','Personne ':'Person ','Personne sans nom':'Person ohne Namen',
'Supprimer':'Löschen','Modifier':'Bearbeiten','Supprimer ce modèle ?':'Diese Vorlage löschen?',
'Choisissez un modèle dans la bibliothèque.':'Wähle einen Textbaustein aus der Bibliothek.',
'Retirer':'Entfernen','Personne enregistrée':'Erfasste Person','Saisie manuelle':'Manuelle Eingabe',
'À compléter : ':'Zu ergänzen: ','Votre texte apparaîtra ici.':'Dein Text erscheint hier.',
' champ(s) manquant(s)':' fehlende Felder','Champs complétés':'Alle Felder ausgefüllt','Aucun passage':'Kein Abschnitt',
'Effacer le rapport et les personnes de cette session ?':'Protokoll und Personen dieser Sitzung löschen?',
'Texte copié.':'Text kopiert.','Copie indisponible. Sélectionnez le texte manuellement.':'Kopieren nicht möglich. Bitte markiere den Text manuell.',
'Modèles importés.':'Vorlagen importiert.','Fichier JSON invalide.':'Ungültige JSON-Datei.',
'Cache hors ligne prêt':'Offline-Cache bereit','Mode local · cache indisponible':'Lokale Verarbeitung · Offline-Cache nicht verfügbar',
'Rechercher':'Suchen','Rechercher un modèle…':'Textbaustein suchen…'
};
let lang='de', cacheState='Mode local';
try{if(localStorage.getItem('policereport.language')==='fr')lang='fr'}catch{}
const tr=t=>lang==='de'?(translations[t]||t):t;
const keyFor=l=>l==='fr'?'policereport.templates.v1':'policereport.templates.de.v1';
let people=[],sections=[],editing=null,templates=[];
function valid(t){return t&&typeof t.title==='string'&&t.title.trim()&&typeof t.body==='string'&&t.body.trim()&&t.title.length<=100&&t.body.length<=30000}
function loadTemplates(){templates=lang==='de'?deDefaults:frDefaults;try{const saved=JSON.parse(localStorage.getItem(keyFor(lang)));if(Array.isArray(saved)&&saved.every(valid))templates=saved}catch{}}
loadTemplates();
const staticNodes=[];
for(const root of document.querySelectorAll('header, aside, main, dialog, footer')){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while(n=walker.nextNode()){const key=n.nodeValue.trim();if(Object.hasOwn(translations,key))staticNodes.push([n,key,n.nodeValue]);}
}
const switcher=document.createElement('button');switcher.id='language-switch';switcher.type='button';switcher.className='secondary';$('offline').after(switcher);
function applyLanguage(){document.documentElement.lang=lang;document.title='PoliceReport · '+(lang==='de'?'Protokollassistent':'Assistant de rédaction');
 for(const [n,k,original] of staticNodes)n.nodeValue=original.replace(k,tr(k));
 $('search').placeholder=tr('Rechercher un modèle…');$('search').setAttribute('aria-label',tr('Rechercher'));
 $('offline').textContent=tr(cacheState);switcher.textContent=lang==='de'?'FR · Français':'DE · Deutsch';switcher.setAttribute('aria-label',lang==='de'?'Auf Französisch wechseln':'Passer en allemand');
 $('status').textContent='';renderPeople();renderTemplates();renderSections();
}
switcher.onclick=()=>{lang=lang==='de'?'fr':'de';try{localStorage.setItem('policereport.language',lang)}catch{}loadTemplates();applyLanguage();if(sections.length)$('status').textContent=lang==='de'?'Vorhandene Abschnitte bleiben in ihrer ursprünglichen Sprache.':'Les passages existants conservent leur langue d’origine.'};
const uid=()=>crypto.randomUUID();
function el(tag,text,cls){let n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,cls='secondary'){let b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
function field(label,value,fn){let l=el('label',label),i=el('input');i.value=value||'';i.oninput=()=>fn(i.value);l.append(i);return l}
function fields(body){return [...new Set([...body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map(m=>m[1].trim()))]}
function save(){try{localStorage.setItem(keyFor(lang),JSON.stringify(templates));}catch{$('status').textContent=tr('Enregistrement local indisponible.')}renderTemplates()}
function renderPeople(){let box=$('people');box.replaceChildren();if(!people.length)box.append(el('p',tr('Aucune personne renseignée.')));people.forEach((p,i)=>{let c=el('div',undefined,'item');c.append(field(tr('Personne ')+(i+1),p.name,v=>{p.name=v;renderPreview();document.querySelectorAll('select[data-person]').forEach(s=>{for(const o of s.options)if(o.value===p.id)o.textContent=v||tr('Personne sans nom')})}),button(tr('Supprimer'),()=>{people=people.filter(x=>x!==p);renderPeople();renderSections()},'danger'));box.append(c)})}
function renderTemplates(){let box=$('templates'),q=$('search').value.toLowerCase();box.replaceChildren();templates.filter(t=>(t.title+' '+t.body).toLowerCase().includes(q)).forEach(t=>{let c=el('div',undefined,'item'),h=el('div',undefined,'heading');h.append(el('strong',t.title),button(tr('+ Ajouter'),()=>{sections.push({id:uid(),title:t.title,body:t.body,values:{},persons:{}});renderSections()},''));c.append(h,button(tr('Modifier'),()=>openEditor(t)),document.createTextNode(' '),button(tr('Supprimer'),()=>{if(confirm(tr('Supprimer ce modèle ?'))){templates=templates.filter(x=>x!==t);save()}},'danger'));box.append(c)})}
function renderSections(){let box=$('sections');box.replaceChildren();if(!sections.length)box.append(el('p',tr('Choisissez un modèle dans la bibliothèque.')));sections.forEach((s,i)=>{let c=el('div',undefined,'item'),h=el('div',undefined,'heading'),up=button('↑',()=>move(i,-1)),down=button('↓',()=>move(i,1));up.disabled=!i;down.disabled=i===sections.length-1;h.append(el('strong',(i+1)+'. '+s.title),up,down,button(tr('Retirer'),()=>{sections.splice(i,1);renderSections()},'danger'));c.append(h);fields(s.body).forEach(f=>{if(['personne','person'].includes(f.toLowerCase())&&people.length){let l=el('label',tr('Personne enregistrée')),sel=el('select');sel.dataset.person='';sel.append(new Option(tr('Saisie manuelle'),''));people.forEach(p=>sel.append(new Option(p.name||tr('Personne sans nom'),p.id)));sel.value=s.persons[f]||'';sel.onchange=()=>{s.persons[f]=sel.value;renderSections()};l.append(sel);c.append(l)}if(!people.some(p=>p.id===s.persons[f]))c.append(field(f,s.values[f],v=>{s.values[f]=v;renderPreview()}))});box.append(c)});renderPreview()}
function move(i,d){let target=i+d;if(target<0||target>=sections.length)return;[sections[i],sections[target]]=[sections[target],sections[i]];renderSections()}
function renderPreview(){let missing=0;let result=sections.map(s=>s.body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(_,raw)=>{let f=raw.trim(),p=people.find(x=>x.id===s.persons[f]),v=(p?p.name:s.values[f])||'';if(!v.trim()){missing++;return '['+tr('À compléter : ')+f+']'}return v})).join('\n\n');$('preview').textContent=result||tr('Votre texte apparaîtra ici.');$('checks').textContent=missing?missing+tr(' champ(s) manquant(s)'):sections.length?tr('Champs complétés'):tr('Aucun passage');$('copy').disabled=$('download').disabled=!sections.length||missing>0;return result}
function openEditor(t){editing=t||null;$('title').value=t?.title||'';$('body').value=t?.body||'';$('editor').showModal()}
$('template-form').onsubmit=e=>{e.preventDefault();let t={id:editing?.id||uid(),title:$('title').value.trim(),body:$('body').value.trim()};if(!valid(t))return;templates=editing?templates.map(x=>x===editing?t:x):[...templates,t];save();$('editor').close()};
$('cancel').onclick=()=>$('editor').close();$('new-template').onclick=()=>openEditor(null);$('add-person').onclick=()=>{people.push({id:uid(),name:''});renderPeople();renderSections()};$('search').oninput=renderTemplates;
$('reset').onclick=()=>{if(!sections.length&&!people.length||confirm(tr('Effacer le rapport et les personnes de cette session ?'))){people=[];sections=[];renderPeople();renderSections()}};
function download(name,data,type){let url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(renderPreview());$('status').textContent=tr('Texte copié.')}catch{$('status').textContent=tr('Copie indisponible. Sélectionnez le texte manuellement.')}};
$('download').onclick=()=>download('rapport-fictif.txt',renderPreview(),'text/plain;charset=utf-8');$('export').onclick=()=>download('models-police-report.json',JSON.stringify(templates,null,2),'application/json');
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{let f=$('file').files[0];if(!f||f.size>1000000)throw Error();let a=JSON.parse(await f.text());if(!Array.isArray(a)||a.length>200||!a.every(valid))throw Error();templates=[...templates,...a.map(t=>({id:uid(),title:t.title,body:t.body}))];save();$('status').textContent=tr('Modèles importés.')}catch{$('status').textContent=tr('Fichier JSON invalide.')}$('file').value=''};
applyLanguage();
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{cacheState='Cache hors ligne prêt';$('offline').textContent=tr(cacheState)}).catch(()=>{cacheState='Mode local · cache indisponible';$('offline').textContent=tr(cacheState)})}
