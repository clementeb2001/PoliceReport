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
Object.assign(translations,{
'Assistant de rédaction · Version 2':'Protokollassistent · Version 2',
'ESPACE DE TRAVAIL':'ARBEITSPLATZ','Créer un rapport':'Protokoll erstellen','De la saisie des faits au texte final, en un seul endroit.':'Von der Sachverhaltserfassung bis zum fertigen Text – an einem Ort.',
'Bibliothèque':'Textbausteine','Textes réutilisables':'Wiederverwendbare Vorlagen','Tous':'Alle','★ Favoris':'★ Favoriten','Catégorie':'Kategorie',
'Données de base':'Grunddaten','Réutiliser les informations communes, si nécessaire.':'Gemeinsame Angaben bei Bedarf wiederverwenden.',
'Date':'Datum','Heure':'Uhrzeit','Lieu':'Ort','Compléter les champs vides':'Leere Felder übernehmen',
'Personnes':'Personen','Rapport':'Protokoll','Aperçu':'Vorschau','Votre texte prêt à copier':'Dein fertiger Text zum Kopieren',
'+ Texte libre':'+ Freitext','Texte libre':'Freitext','Texte libre du rapport':'Freier Protokolltext',
'BIBLIOTHÈQUE':'VORLAGENBIBLIOTHEK','Général':'Allgemein','Identité':'Identität','Mesures':'Maßnahmen','Constatations':'Feststellungen','Communication':'Kommunikation','Personnalisé':'Eigene Vorlagen',
'Toutes catégories':'Alle Kategorien',' modèles':' Vorlagen',' passage(s)':' Abschnitte','Aucun résultat.':'Keine passenden Vorlagen.',
'Aucun passage. Ajoutez un modèle ou un texte libre.':'Noch keine Abschnitte. Füge eine Vorlage oder Freitext hinzu.',
'Déplacer vers le haut':'Nach oben verschieben','Déplacer vers le bas':'Nach unten verschieben','Dupliquer':'Duplizieren','Ajouter aux favoris':'Zu Favoriten hinzufügen','Retirer des favoris':'Aus Favoriten entfernen',
'Complet':'Vollständig',' champ(s) ouvert(s)':' offene Felder',' mots · ':' Wörter · ',' caractères':' Zeichen',
'Renseignez les données de base à reprendre.':'Trage zuerst die gewünschten Grunddaten ein.',
'Champs vides complétés : ':'Leere Felder übernommen: ','Copie du rapport terminée.':'Protokolltext kopiert.',
'Téléchargement préparé.':'Datei zum Herunterladen erstellt.'
});
const groups={general:'Général',identity:'Identité',measures:'Mesures',observations:'Constatations',communication:'Communication',custom:'Personnalisé'};
const baseGroups=['identity','observations','measures','communication','measures','communication','observations','communication','measures','general'];
for(const list of [frDefaults,deDefaults])list.forEach((t,i)=>t.category=baseGroups[i]);
let lang='de',cacheState='Mode local',people=[],sections=[],editing=null,templates=[],favourites=new Set(),onlyFavourites=false;
const tr=t=>lang==='de'?(translations[t]||t):t;
const keyFor=l=>l==='fr'?'policereport.templates.v1':'policereport.templates.de.v1';
const favKey=l=>'policereport.favourites.'+l+'.v1';
const uid=()=>crypto.randomUUID();
function valid(t){return t&&typeof t.title==='string'&&t.title.trim()&&typeof t.body==='string'&&t.body.trim()&&t.title.length<=100&&t.body.length<=30000}
function safeCategory(t){return Object.hasOwn(groups,t.category)?t.category:((t.id||'').match(/^(?:de-)?base-(\d+)$/)?baseGroups[Number(t.id.match(/\d+$/)[0])]||'general':'custom')}
function loadTemplates(){
 const defaults=lang==='de'?deDefaults:frDefaults;templates=defaults.map(t=>({...t}));
 try{const saved=JSON.parse(localStorage.getItem(keyFor(lang)));if(Array.isArray(saved)&&saved.every(valid))templates=saved.map(t=>({id:typeof t.id==='string'?t.id:uid(),title:t.title,body:t.body,category:safeCategory(t)}));}catch{}
 try{const saved=JSON.parse(localStorage.getItem(favKey(lang)));favourites=new Set(Array.isArray(saved)?saved:[])}catch{favourites=new Set()}
}
function save(){try{localStorage.setItem(keyFor(lang),JSON.stringify(templates));}catch{$('status').textContent=tr('Enregistrement local indisponible.')}renderTemplates()}
function toggleFavourite(t){if(favourites.has(t.id))favourites.delete(t.id);else favourites.add(t.id);try{localStorage.setItem(favKey(lang),JSON.stringify([...favourites]))}catch{}renderTemplates()}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
function button(text,fn,cls='secondary',description=''){const b=el('button',text,cls);b.type='button';b.onclick=fn;if(description){b.title=description;b.setAttribute('aria-label',description)}return b}
function field(label,value,fn,wide=false){const l=el('label',label,wide?'wide':''),i=el(wide?'textarea':'input');i.value=value||'';i.spellcheck=false;i.autocomplete='off';i.setAttribute('autocapitalize','off');i.oninput=()=>fn(i.value);l.append(i);return l}
function fields(body){return [...new Set([...body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map(m=>m[1].trim()))]}
function fillCategories(){
 for(const [id,all] of [['category-filter',true],['template-category',false]]){const sel=$(id),prev=sel.value;sel.replaceChildren();if(all)sel.append(new Option(tr('Toutes catégories'),''));Object.entries(groups).forEach(([k,v])=>sel.append(new Option(tr(v),k)));sel.value=all?(Object.hasOwn(groups,prev)?prev:''):(Object.hasOwn(groups,prev)?prev:'custom')}
 $('category-filter').setAttribute('aria-label',tr('Catégorie'));
}
const staticNodes=[];
for(const root of document.querySelectorAll('header, .workspace-intro, main, dialog, footer')){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while(n=walker.nextNode()){const k=n.nodeValue.trim();if(Object.hasOwn(translations,k))staticNodes.push([n,k,n.nodeValue]);}
}
const switcher=button('FR · Français',()=>{lang=lang==='de'?'fr':'de';onlyFavourites=false;loadTemplates();applyLanguage();if(sections.length)$('status').textContent=lang==='de'?'Vorhandene Abschnitte bleiben in ihrer ursprünglichen Sprache.':'Les passages existants conservent leur langue d’origine.'},'secondary');
switcher.id='language-switch';$('offline').after(switcher);
function applyLanguage(){
 document.documentElement.lang=lang;document.title='PoliceReport · '+(lang==='de'?'Protokollassistent':'Assistant de rédaction');
 for(const [n,k,original] of staticNodes)n.nodeValue=original.replace(k,tr(k));
 $('search').placeholder=tr('Rechercher un modèle…');$('search').setAttribute('aria-label',tr('Rechercher'));
 $('context-date').placeholder=lang==='de'?'TT.MM.JJJJ':'JJ.MM.AAAA';
 $('offline').textContent=tr(cacheState);switcher.textContent=lang==='de'?'FR · Français':'DE · Deutsch';switcher.setAttribute('aria-label',lang==='de'?'Auf Französisch wechseln':'Passer en allemand');
 $('cancel').setAttribute('aria-label',tr('Annuler'));$('status').textContent='';fillCategories();renderPeople();renderTemplates();renderSections();
}
function contextValue(f){const k=f.toLowerCase();return ['date','datum'].includes(k)?$('context-date').value.trim():['heure','uhrzeit'].includes(k)?$('context-time').value.trim():['lieu','ort'].includes(k)?$('context-place').value.trim():''}
function sectionValue(s,f){const p=people.find(x=>x.id===s.persons[f]);return (p?p.name:s.values[f])||''}
function applyContext(){let count=0;for(const s of sections)for(const f of fields(s.body)){const v=contextValue(f);if(v&&!sectionValue(s,f).trim()){s.values[f]=v;count++}}
 renderSections();$('status').textContent=tr('Champs vides complétés : ')+count;
}
function addSection(t){
 const values={};for(const f of fields(t.body)){const v=contextValue(f);if(v)values[f]=v;}
 sections.push({id:uid(),title:t.title,body:t.body,values,persons:{}});renderSections();
}
function renderPeople(){
 const box=$('people');box.replaceChildren();if(!people.length)box.append(el('div',tr('Aucune personne renseignée.'),'empty'));
 people.forEach((p,i)=>{const c=el('div',undefined,'item person-item');c.append(field(tr('Personne ')+(i+1),p.name,v=>{p.name=v;renderPreview();document.querySelectorAll('select[data-person]').forEach(s=>{for(const o of s.options)if(o.value===p.id)o.textContent=v||tr('Personne sans nom')})}),button(tr('Supprimer'),()=>{people=people.filter(x=>x!==p);renderPeople();renderSections()},'danger small'));box.append(c)})
}
function renderTemplates(){
 const box=$('templates'),q=$('search').value.toLowerCase(),cat=$('category-filter').value;box.replaceChildren();
 $('all-templates').classList.toggle('active',!onlyFavourites);$('all-templates').setAttribute('aria-pressed',String(!onlyFavourites));$('favorites').classList.toggle('active',onlyFavourites);$('favorites').setAttribute('aria-pressed',String(onlyFavourites));
 const visible=templates.filter(t=>(!onlyFavourites||favourites.has(t.id))&&(!cat||safeCategory(t)===cat)&&(t.title+' '+t.body).toLowerCase().includes(q));
 $('library-count').textContent=visible.length+' / '+templates.length+tr(' modèles');
 if(!visible.length)box.append(el('div',tr('Aucun résultat.'),'empty'));
 visible.forEach(t=>{
  const c=el('article',undefined,'template-item'),h=el('div',undefined,'template-head'),cat=el('span',tr(groups[safeCategory(t)]),'tag'),acts=el('div',undefined,'template-actions');
  const fav=button(favourites.has(t.id)?'★':'☆',()=>toggleFavourite(t),'favorite-button'+(favourites.has(t.id)?' active':''),tr(favourites.has(t.id)?'Retirer des favoris':'Ajouter aux favoris'));fav.setAttribute('aria-pressed',String(favourites.has(t.id)));
  h.append(el('strong',t.title),fav);acts.append(button(tr('+ Ajouter'),()=>addSection(t),''),button(tr('Modifier'),()=>openEditor(t)),button(tr('Supprimer'),()=>{if(confirm(tr('Supprimer ce modèle ?'))){templates=templates.filter(x=>x!==t);favourites.delete(t.id);try{localStorage.setItem(favKey(lang),JSON.stringify([...favourites]))}catch{}save()}},'danger'));
  c.append(h,cat,acts);box.append(c)
 });
}
function isWide(f){return /observation|beobachtung|déclaration|aussage|description|beschreibung|événement|ereignis|instructions|anweisungen|motif|grund|modalit|freitext|texte libre|mitteilung|notification|réaction|reaktion|feststellung/i.test(f)}
function renderSections(){
 const box=$('sections');box.replaceChildren();$('report-count').textContent=sections.length+tr(' passage(s)');
 if(!sections.length)box.append(el('div',tr('Aucun passage. Ajoutez un modèle ou un texte libre.'),'empty'));
 sections.forEach((s,i)=>{
  const c=el('article',undefined,'item section-item'),h=el('div',undefined,'section-head'),heading=el('div'),acts=el('div',undefined,'section-actions'),inputs=el('div',undefined,'section-fields'),state=el('span',undefined,'section-state');
  state.dataset.sectionId=s.id;heading.append(el('strong',(i+1)+'. '+s.title,'section-title'),el('br'),state);
  const up=button('↑',()=>move(i,-1),'secondary',tr('Déplacer vers le haut')),down=button('↓',()=>move(i,1),'secondary',tr('Déplacer vers le bas'));up.disabled=!i;down.disabled=i===sections.length-1;
  acts.append(up,down,button(tr('Dupliquer'),()=>{sections.splice(i+1,0,{...s,id:uid(),values:{...s.values},persons:{...s.persons}});renderSections()}),button(tr('Retirer'),()=>{sections.splice(i,1);renderSections()},'danger'));h.append(heading,acts);c.append(h);
  fields(s.body).forEach(f=>{
   if(['personne','person'].includes(f.toLowerCase())&&people.length){
    const l=el('label',tr('Personne enregistrée')),sel=el('select');sel.dataset.person='';sel.append(new Option(tr('Saisie manuelle'),''));people.forEach(p=>sel.append(new Option(p.name||tr('Personne sans nom'),p.id)));sel.value=s.persons[f]||'';sel.onchange=()=>{s.persons[f]=sel.value;renderSections()};l.append(sel);inputs.append(l);
   }
   if(!people.some(p=>p.id===s.persons[f]))inputs.append(field(f,s.values[f],v=>{s.values[f]=v;renderPreview()},isWide(f)));
  });
  c.append(inputs);box.append(c)
 });renderPreview()
}
function move(i,d){const target=i+d;if(target<0||target>=sections.length)return;[sections[i],sections[target]]=[sections[target],sections[i]];renderSections()}
function renderPreview(){
 let missing=0;const result=sections.map(s=>{let sectionMissing=0;const rendered=s.body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(_,raw)=>{const f=raw.trim(),v=sectionValue(s,f);if(!v.trim()){missing++;sectionMissing++;return '['+tr('À compléter : ')+f+']'}return v});const state=document.querySelector('[data-section-id="'+s.id+'"]');if(state){state.textContent=sectionMissing?sectionMissing+tr(' champ(s) ouvert(s)'):tr('Complet');state.classList.toggle('complete',sectionMissing===0)}return rendered}).join('\n\n');
 $('preview').textContent=result||tr('Votre texte apparaîtra ici.');$('checks').textContent=missing?missing+tr(' champ(s) manquant(s)'):sections.length?tr('Champs complétés'):tr('Aucun passage');
 $('checks').classList.toggle('incomplete',missing>0);$('checks').classList.toggle('complete',sections.length>0&&missing===0);
 const words=result.trim()?result.trim().split(/\s+/).length:0;$('stats').textContent=words+tr(' mots · ')+result.length+tr(' caractères');
 $('copy').disabled=$('download').disabled=$('download-word').disabled=!sections.length||missing>0;return result
}
function openEditor(t){editing=t||null;$('title').value=t?.title||'';$('body').value=t?.body||'';$('template-category').value=t?safeCategory(t):'custom';$('editor').showModal()}
$('template-form').onsubmit=e=>{e.preventDefault();const t={id:editing?.id||uid(),title:$('title').value.trim(),body:$('body').value.trim(),category:$('template-category').value};if(!valid(t))return;templates=editing?templates.map(x=>x===editing?t:x):[...templates,t];save();$('editor').close()};
$('cancel').onclick=()=>$('editor').close();$('new-template').onclick=()=>openEditor(null);$('add-person').onclick=()=>{people.push({id:uid(),name:''});renderPeople();renderSections()};
$('search').oninput=renderTemplates;$('category-filter').onchange=renderTemplates;$('all-templates').onclick=()=>{onlyFavourites=false;renderTemplates()};$('favorites').onclick=()=>{onlyFavourites=true;renderTemplates()};
$('add-free').onclick=()=>addSection({title:tr('Texte libre'),body:lang==='de'?'{{Freitext}}':'{{Texte libre du rapport}}'});$('apply-context').onclick=applyContext;
$('reset').onclick=()=>{if(!sections.length&&!people.length&&!$('context-date').value&&!$('context-time').value&&!$('context-place').value||confirm(tr('Effacer le rapport et les personnes de cette session ?'))){people=[];sections=[];for(const id of ['context-date','context-time','context-place'])$(id).value='';renderPeople();renderSections();$('status').textContent=''}};
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function rtf(text){let escaped='';for(const ch of text){if(ch==='\n')escaped+='\\par\n';else if(ch==='\\'||ch==='{'||ch==='}')escaped+='\\'+ch;else if(ch.charCodeAt(0)>127){for(let i=0;i<ch.length;i++){let n=ch.charCodeAt(i);escaped+='\\u'+(n>32767?n-65536:n)+'?'}}else escaped+=ch}return '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs24 '+escaped+'}'}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(renderPreview());$('status').textContent=tr('Texte copié.')}catch{$('status').textContent=tr('Copie indisponible. Sélectionnez le texte manuellement.')}};
$('download').onclick=()=>{download(lang==='de'?'protokoll-fiktiv.txt':'rapport-fictif.txt',renderPreview(),'text/plain;charset=utf-8');$('status').textContent=tr('Téléchargement préparé.')};
$('download-word').onclick=()=>{download(lang==='de'?'protokoll-fiktiv.rtf':'rapport-fictif.rtf',rtf(renderPreview()),'application/rtf');$('status').textContent=tr('Téléchargement préparé.')};
$('export').onclick=()=>download('models-police-report-'+lang+'.json',JSON.stringify(templates,null,2),'application/json');
$('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const f=$('file').files[0];if(!f||f.size>1000000)throw Error();const a=JSON.parse(await f.text());if(!Array.isArray(a)||a.length>200||!a.every(valid))throw Error();templates=[...templates,...a.map(t=>({id:uid(),title:t.title,body:t.body,category:safeCategory(t)}))];save();$('status').textContent=tr('Modèles importés.')}catch{$('status').textContent=tr('Fichier JSON invalide.')}$('file').value=''};
loadTemplates();applyLanguage();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{cacheState='Cache hors ligne prêt';$('offline').textContent=tr(cacheState)}).catch(()=>{cacheState='Mode local · cache indisponible';$('offline').textContent=tr(cacheState)});
