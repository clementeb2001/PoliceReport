'use strict';
const $ = (id) => document.getElementById(id);
const frDefaults = [
  [
    'Vérification d’identité',
    'Il a été procédé à une vérification de l’identité de {{personne}} à {{lieu}}, le {{date}} à {{heure}}. L’identité a été vérifiée au moyen de {{document}}. Résultat : {{résultat}}.'
  ],
  [
    'Arrivée sur les lieux',
    'Le {{date}} à {{heure}}, nous sommes arrivés à {{lieu}}. Situation constatée : {{observations}}.'
  ],
  [
    'Saisie',
    'Le {{date}} à {{heure}}, à {{lieu}}, il a été procédé à la saisie de {{objet}} auprès de {{personne}}. Motif : {{motif}}. État et description : {{description}}. Destination : {{destination}}.'
  ],
  ['Audition', 'Le {{date}} à {{heure}}, à {{lieu}}, {{personne}} a déclaré ce qui suit : {{déclaration}}.'],
  [
    'Remise d’un objet',
    'Le {{date}} à {{heure}}, {{objet}} a été remis à {{personne}} à {{lieu}}. Modalités : {{modalités}}.'
  ],
  [
    'Contact avec une autorité',
    'Le {{date}} à {{heure}}, nous avons pris contact avec {{autorité}} concernant {{objet}}. Instructions reçues : {{instructions}}.'
  ],
  [
    'Constatations',
    'À {{lieu}}, le {{date}} à {{heure}}, les constatations suivantes ont été effectuées : {{observations}}.'
  ],
  [
    'Notification',
    'Le {{date}} à {{heure}}, à {{lieu}}, {{personne}} a reçu la notification suivante : {{notification}}. Réaction : {{réaction}}.'
  ],
  [
    'Transport',
    'Le {{date}} à {{heure}}, [[form:l’intéressé|l’intéressée|les intéressés|les intéressées]] {{personne}} [[form:a été transporté|a été transportée|ont été transportés|ont été transportées]] de {{départ}} à {{destination}}. Modalités : {{modalités}}.'
  ],
  ['Chronologie libre', 'Le {{date}} à {{heure}}, à {{lieu}}, {{événement}}.']
].map(([title, body], i) => ({ id: 'base-' + i, title, body }));
const deDefaults = [
  [
    'Identitätsüberprüfung',
    'Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} die Identität von {{Person}} überprüft. Der Identitätsnachweis erfolgte anhand von {{Dokument}}. Ergebnis: {{Ergebnis}}.'
  ],
  [
    'Eintreffen am Einsatzort',
    'Am {{Datum}} um {{Uhrzeit}} trafen wir in {{Ort}} ein. Vorgefundene Situation: {{Beobachtungen}}.'
  ],
  [
    'Beschlagnahmung',
    'Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} bei {{Person}} folgender Gegenstand beschlagnahmt: {{Gegenstand}}. Grund: {{Grund}}. Zustand und Beschreibung: {{Beschreibung}}. Verbleib: {{Verbleib}}.'
  ],
  ['Anhörung', 'Am {{Datum}} um {{Uhrzeit}} erklärte {{Person}} in {{Ort}} Folgendes: {{Aussage}}.'],
  [
    'Übergabe eines Gegenstandes',
    'Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} folgender Gegenstand an {{Person}} übergeben: {{Gegenstand}}. Modalitäten: {{Modalitäten}}.'
  ],
  [
    'Kontakt mit einer Behörde',
    'Am {{Datum}} um {{Uhrzeit}} nahmen wir bezüglich {{Gegenstand}} Kontakt mit {{Behörde}} auf. Erhaltene Anweisungen: {{Anweisungen}}.'
  ],
  [
    'Feststellungen',
    'Am {{Datum}} um {{Uhrzeit}} wurden in {{Ort}} folgende Feststellungen getroffen: {{Beobachtungen}}.'
  ],
  [
    'Mitteilung',
    'Am {{Datum}} um {{Uhrzeit}} erhielt {{Person}} in {{Ort}} folgende Mitteilung: {{Mitteilung}}. Reaktion: {{Reaktion}}.'
  ],
  [
    'Transport',
    'Am {{Datum}} um {{Uhrzeit}} wurde {{Person}} von {{Abfahrt}} nach {{Ziel}} transportiert. Modalitäten: {{Modalitäten}}.'
  ],
  [
    'Freier chronologischer Eintrag',
    'Am {{Datum}} um {{Uhrzeit}} ereignete sich in {{Ort}} Folgendes: {{Ereignis}}.'
  ]
].map(([title, body], i) => ({ id: 'de-base-' + i, title, body }));
const translations = {
  'Assistant de rédaction · Version 1': 'Protokollassistent · Version 1',
  'Mode local': 'Lokale Verarbeitung',
  'Prototype de démonstration.': 'Demonstrationsprototyp.',
  'Données fictives uniquement. Les modèles ne sont pas validés pour un usage professionnel.':
    'Nur fiktive Daten. Die Vorlagen sind nicht für den dienstlichen Einsatz geprüft.',
  '1 · Personnes': '1 · Personen',
  '2 · Bibliothèque': '2 · Textbausteine',
  '3 · Rapport': '3 · Protokoll',
  '4 · Aperçu': '4 · Vorschau',
  '+ Ajouter': '+ Hinzufügen',
  '+ Modèle': '+ Vorlage',
  'Nouveau rapport': 'Neues Protokoll',
  'Réutilisez une personne dans les différents passages du rapport.':
    'Verwende Personen in mehreren Abschnitten des Protokolls.',
  'Importer JSON': 'JSON importieren',
  'Exporter les modèles': 'Vorlagen exportieren',
  'Ajoutez les passages réellement nécessaires et complétez les champs.':
    'Füge die benötigten Abschnitte hinzu und ergänze die Eingabefelder.',
  'Copier le texte': 'Text kopieren',
  'Exporter TXT': 'TXT exportieren',
  'Modifier le modèle': 'Vorlage bearbeiten',
  Titre: 'Titel',
  Texte: 'Text',
  "Utilisez des champs comme {{personne}}, {{lieu}}, {{date}}. Aucun fait n'est ajouté automatiquement.":
    'Verwende Felder wie {{Person}}, {{Ort}}, {{Datum}}. Es werden keine Tatsachen automatisch ergänzt.',
  Enregistrer: 'Speichern',
  Annuler: 'Abbrechen',
  'Traitement dans le navigateur · Les données du rapport restent en mémoire pendant la session. Seuls les modèles personnalisés sont enregistrés localement.':
    'Verarbeitung im Browser · Protokolldaten bleiben während der Sitzung im Arbeitsspeicher. Nur eigene Vorlagen werden lokal gespeichert.',
  'Enregistrement local indisponible.': 'Lokales Speichern nicht verfügbar.',
  'Aucune personne renseignée.': 'Keine Personen erfasst.',
  'Personne ': 'Person ',
  'Personne sans nom': 'Person ohne Namen',
  Supprimer: 'Löschen',
  Modifier: 'Bearbeiten',
  'Supprimer ce modèle ?': 'Diese Vorlage löschen?',
  'Choisissez un modèle dans la bibliothèque.': 'Wähle einen Textbaustein aus der Bibliothek.',
  Retirer: 'Entfernen',
  'Personne enregistrée': 'Erfasste Person',
  'Saisie manuelle': 'Manuelle Eingabe',
  'À compléter : ': 'Zu ergänzen: ',
  'Votre texte apparaîtra ici.': 'Dein Text erscheint hier.',
  ' champ(s) manquant(s)': ' fehlende Felder',
  'Champs complétés': 'Alle Felder ausgefüllt',
  'Aucun passage': 'Kein Abschnitt',
  'Effacer le rapport et les personnes de cette session ?': 'Protokoll und Personen dieser Sitzung löschen?',
  'Texte copié.': 'Text kopiert.',
  'Copie indisponible. Sélectionnez le texte manuellement.':
    'Kopieren nicht möglich. Bitte markiere den Text manuell.',
  'Modèles importés.': 'Vorlagen importiert.',
  'Fichier JSON invalide.': 'Ungültige JSON-Datei.',
  'Aucun nouveau modèle (déjà présents).': 'Keine neuen Vorlagen (bereits vorhanden).',
  'Cache hors ligne prêt': 'Offline-Cache bereit',
  'Mode local · cache indisponible': 'Lokale Verarbeitung · Offline-Cache nicht verfügbar',
  Rechercher: 'Suchen',
  'Rétablir les modèles standard': 'Standardvorlagen wiederherstellen',
  'Rechercher un modèle…': 'Textbaustein suchen…'
};
Object.assign(translations, {
  'Assistant de rédaction · Version 2': 'Protokollassistent · Version 2',
  'ESPACE DE TRAVAIL': 'ARBEITSPLATZ',
  'Créer un rapport': 'Protokoll erstellen',
  'De la saisie des faits au texte final, en un seul endroit.':
    'Von der Sachverhaltserfassung bis zum fertigen Text – an einem Ort.',
  Bibliothèque: 'Textbausteine',
  'Textes réutilisables': 'Wiederverwendbare Vorlagen',
  Tous: 'Alle',
  '★ Favoris': '★ Favoriten',
  Catégorie: 'Kategorie',
  'Données de base': 'Grunddaten',
  'Réutiliser les informations communes, si nécessaire.': 'Gemeinsame Angaben bei Bedarf wiederverwenden.',
  Date: 'Datum',
  Heure: 'Uhrzeit',
  Lieu: 'Ort',
  'Compléter les champs vides': 'Leere Felder übernehmen',
  Personnes: 'Personen',
  Rapport: 'Protokoll',
  Aperçu: 'Vorschau',
  'Votre texte prêt à copier': 'Dein fertiger Text zum Kopieren',
  '+ Texte libre': '+ Freitext',
  'Texte libre': 'Freitext',
  'Texte libre du rapport': 'Freier Protokolltext',
  BIBLIOTHÈQUE: 'VORLAGENBIBLIOTHEK',
  Général: 'Allgemein',
  Identité: 'Identität',
  Mesures: 'Maßnahmen',
  Constatations: 'Feststellungen',
  Communication: 'Kommunikation',
  Personnalisé: 'Eigene Vorlagen',
  'Toutes catégories': 'Alle Kategorien',
  ' modèles': ' Vorlagen',
  ' passage(s)': ' Abschnitte',
  'Aucun résultat.': 'Keine passenden Vorlagen.',
  'Aucun passage. Ajoutez un modèle ou un texte libre.':
    'Noch keine Abschnitte. Füge eine Vorlage oder Freitext hinzu.',
  'Déplacer vers le haut': 'Nach oben verschieben',
  'Déplacer vers le bas': 'Nach unten verschieben',
  Dupliquer: 'Duplizieren',
  'Ajouter aux favoris': 'Zu Favoriten hinzufügen',
  'Retirer des favoris': 'Aus Favoriten entfernen',
  Complet: 'Vollständig',
  ' champ(s) ouvert(s)': ' offene Felder',
  ' mots · ': ' Wörter · ',
  ' caractères': ' Zeichen',
  'Renseignez les données de base à reprendre.': 'Trage zuerst die gewünschten Grunddaten ein.',
  'Champs vides complétés : ': 'Leere Felder übernommen: ',
  'Copie du rapport terminée.': 'Protokolltext kopiert.',
  'Téléchargement préparé.': 'Datei zum Herunterladen erstellt.'
});
Object.assign(translations, {
  'Assistant de rédaction · Version 3': 'Protokollassistent · Version 3',
  'Modèles de rapport': 'Vorgangsvorlagen',
  '▤': '▤',
  'Contrôle de cohérence': 'Plausibilitätsprüfung',
  '✓ Vérifier la langue': '✓ Sprache prüfen',
  'Chargement des ressources linguistiques locales…': 'Lokale Sprachpakete werden geladen…',
  'Modèles intelligents': 'Intelligente Textbausteine',
  'Bloc facultatif :': 'Optionale Passage:',
  'Formes grammaticales :': 'Grammatische Varianten:',
  'Les critères sont saisis manuellement ; aucune action ni fait n’est inventé.':
    'Auswahl erfolgt manuell; Maßnahmen und Tatsachen werden niemals erfunden.',
  'Choisissez une structure générique et les passages utiles. Les faits restent à saisir ; les modèles ne constituent pas des exigences légales validées.':
    'Wähle eine allgemeine Struktur und benötigte Abschnitte. Alle Tatsachen müssen eingegeben werden; die Vorlagen sind keine fachlich validierten Pflichtangaben.',
  'Ajouter les passages sélectionnés': 'Ausgewählte Abschnitte einfügen',
  'CORRECTION LOCALE': 'LOKALE KORREKTUR',
  'Orthographe, grammaire et style': 'Rechtschreibung, Grammatik und Stil',
  'Les suggestions sont à vérifier. Aucun texte n’est envoyé à un serveur ; aucune correction n’est appliquée automatiquement.':
    'Vorschläge bitte prüfen. Kein Text wird an einen Server gesendet; keine Korrektur wird automatisch übernommen.',
  'Langue du texte': 'Textsprache',
  'Automatique (DE / FR)': 'Automatisch (DE / FR)',
  'Vérifier le texte': 'Text prüfen',
  'Texte à corriger': 'Text zur Korrektur',
  'Suggestions de correction': 'Korrekturvorschläge',
  'Utiliser le texte révisé': 'Überarbeiteten Text übernehmen',
  'Forme grammaticale': 'Grammatische Form',
  'Choisir…': 'Auswählen…',
  'Masculin singulier': 'Männlich, Einzahl',
  'Féminin singulier': 'Weiblich, Einzahl',
  'Pluriel masculin / mixte': 'Mehrzahl, männlich/gemischt',
  'Pluriel féminin': 'Mehrzahl, weiblich',
  'Aucun indice selon les règles disponibles.': 'Keine Auffälligkeiten nach den verfügbaren Regeln.',
  ' indice(s) à vérifier': ' Hinweise zur Prüfung',
  'Le texte révisé est utilisé pour la copie et l’export.':
    'Der überarbeitete Text wird zum Kopieren und Exportieren verwendet.',
  'Le rapport source a changé ; la révision doit être refaite.':
    'Das Protokoll wurde geändert; die Sprachprüfung muss erneut durchgeführt werden.',
  ' passages ajoutés.': ' Abschnitte hinzugefügt.'
});
Object.assign(translations, {
  'Assistant de rédaction · Version 3.1': 'Protokollassistent · Version 3.1',
  Confidentialité: 'Datenschutz',
  CONFIDENTIALITÉ: 'DATENSCHUTZ',
  'Traitement local': 'Lokale Verarbeitung',
  Fermer: 'Schließen',
  'Les modèles sont enregistrés dans ce navigateur. N’y incluez aucune donnée de dossier ni donnée personnelle.':
    'Vorlagen bleiben in diesem Browser gespeichert. Trage dort keine Vorgangs- oder Personendaten ein.',
  'Les données du rapport et les personnes restent dans la mémoire de cet onglet et sont effacées lorsqu’on quitte ou recharge la page.':
    'Protokolldaten und Personen bleiben im Arbeitsspeicher dieses Tabs und werden beim Verlassen oder Neuladen gelöscht.',
  'Les modèles généraux et favoris sont enregistrés dans le navigateur. Aucun texte saisi n’est envoyé par cette application.':
    'Allgemeine Vorlagen und Favoriten werden im Browser gespeichert. Die App überträgt keine eingegebenen Texte.',
  'Après la mise en cache complète, l’application bloque toutes les requêtes sauf les fichiers statiques exacts de cette version ; les ressources viennent du cache. Le navigateur peut vérifier les mises à jour du programme.':
    'Nach dem vollständigen Laden blockiert die App alle Anfragen außer den genau festgelegten Programmdateien, die aus dem lokalen Cache stammen. Der Browser kann nach Programmupdates suchen.',
  'Copier et exporter transmet le texte uniquement au presse-papiers ou au fichier local. Les fonctions du système, extensions et synchronisations du navigateur échappent au contrôle de l’application.':
    'Kopieren und Export geben den Text ausschließlich an die Zwischenablage oder eine lokale Datei weiter. Systemfunktionen, Erweiterungen und Browser-Synchronisierung liegen außerhalb der Kontrolle der App.',
  'Préparation du cache hors ligne…': 'Offline-Cache wird vorbereitet…',
  'Cache hors ligne incomplet': 'Offline-Cache noch nicht bereit',
  'Une mise à jour est prête. Rechargez la page après avoir terminé votre rapport.':
    'Ein Update ist bereit. Lade neu, nachdem du dein Protokoll abgeschlossen hast.',
  '[[?Libellé]] texte [[/]]': '[[?Bezeichnung]] Text [[/]]',
  '[[form:masculin|féminin|pluriel masculin|pluriel féminin]]':
    '[[form:männlich|weiblich|Mehrzahl m/gemischt|Mehrzahl weiblich]]'
});
const groups = {
  general: 'Général',
  identity: 'Identité',
  measures: 'Mesures',
  observations: 'Constatations',
  communication: 'Communication',
  custom: 'Personnalisé'
};
const baseGroups = [
  'identity',
  'observations',
  'measures',
  'communication',
  'measures',
  'communication',
  'observations',
  'communication',
  'measures',
  'general'
];
for (const list of [frDefaults, deDefaults]) list.forEach((t, i) => (t.category = baseGroups[i]));
let lang = 'de',
  cacheState = 'Mode local',
  people = [],
  sections = [],
  editing = null,
  templates = [],
  favourites = new Set(),
  onlyFavourites = false,
  rawReport = '',
  reviewedText = null,
  reviewedSource = null;
const tr = (t) => (lang === 'de' ? translations[t] || t : t);
const countText = (n, deOne, deMany, frOne, frMany) =>
  n + ' ' + (lang === 'de' ? (n === 1 ? deOne : deMany) : n === 1 ? frOne : frMany);
const keyFor = (l) => (l === 'fr' ? 'policereport.templates.v1' : 'policereport.templates.de.v1');
const favKey = (l) => 'policereport.favourites.' + l + '.v1';
const uid = () => crypto.randomUUID();
// Prototype-free maps: field names like {{constructor}} must never resolve to Object.prototype members.
const dict = (o) => Object.assign(Object.create(null), o);
function valid(t) {
  return (
    t &&
    typeof t.title === 'string' &&
    t.title.trim() &&
    typeof t.body === 'string' &&
    t.body.trim() &&
    t.title.length <= 100 &&
    t.body.length <= 30000
  );
}
function safeCategory(t) {
  return Object.hasOwn(groups, t.category)
    ? t.category
    : (t.id || '').match(/^(?:de-)?base-(\d+)$/)
      ? baseGroups[Number(t.id.match(/\d+$/)[0])] || 'general'
      : 'custom';
}
const staleTransportFr =
  'Le {{date}} à {{heure}}, {{personne}} a été transportée de {{départ}} à {{destination}}. Modalités : {{modalités}}.';
function loadTemplates() {
  const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...PRFeatures.smart[lang]];
  templates = defaults.map((t) => ({ ...t }));
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(lang)));
    if (Array.isArray(saved) && saved.every(valid)) {
      templates = saved.map((t) => ({
        id: typeof t.id === 'string' ? t.id : uid(),
        title: t.title,
        body: t.body,
        category: safeCategory(t)
      }));
      const migration = 'policereport.smart-v3.' + lang;
      if (!localStorage.getItem(migration)) {
        for (const t of PRFeatures.smart[lang])
          if (!templates.some((x) => x.id === t.id)) templates.push({ ...t });
        localStorage.setItem(keyFor(lang), JSON.stringify(templates));
        localStorage.setItem(migration, '1');
      }
      if (lang === 'fr' && !localStorage.getItem('policereport.fix-transport.fr')) {
        const fixed = frDefaults[8];
        for (const t of templates) if (t.id === fixed.id && t.body === staleTransportFr) t.body = fixed.body;
        localStorage.setItem(keyFor(lang), JSON.stringify(templates));
        localStorage.setItem('policereport.fix-transport.fr', '1');
      }
    }
  } catch {}
  try {
    const saved = JSON.parse(localStorage.getItem(favKey(lang)));
    favourites = new Set(Array.isArray(saved) ? saved : []);
  } catch {
    favourites = new Set();
  }
}
function save() {
  try {
    localStorage.setItem(keyFor(lang), JSON.stringify(templates));
    localStorage.setItem('policereport.smart-v3.' + lang, '1');
  } catch {
    $('status').textContent = tr('Enregistrement local indisponible.');
  }
  renderTemplates();
}
function toggleFavourite(t) {
  if (favourites.has(t.id)) favourites.delete(t.id);
  else favourites.add(t.id);
  try {
    localStorage.setItem(favKey(lang), JSON.stringify([...favourites]));
  } catch {}
  renderTemplates();
}
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls = 'secondary', description = '') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.onclick = fn;
  if (description) {
    b.title = description;
    b.setAttribute('aria-label', description);
  }
  return b;
}
function field(label, value, fn, wide = false) {
  const l = el('label', label, wide ? 'wide' : ''),
    i = el(wide ? 'textarea' : 'input');
  i.value = value || '';
  i.spellcheck = false;
  i.autocomplete = 'off';
  i.setAttribute('autocorrect', 'off');
  i.setAttribute('autocapitalize', 'off');
  i.oninput = () => fn(i.value);
  l.append(i);
  return l;
}
const K = (f) => f.toLowerCase();
// One field per name, regardless of letter case ({{Person}} and {{person}} are the same field); first spelling is the label.
function fields(body) {
  const seen = new Map();
  for (const m of body.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const n = m[1].trim();
    if (!seen.has(K(n))) seen.set(K(n), n);
  }
  return [...seen.values()];
}
function fillCategories() {
  for (const [id, all] of [
    ['category-filter', true],
    ['template-category', false]
  ]) {
    const sel = $(id),
      prev = sel.value;
    sel.replaceChildren();
    if (all) sel.append(new Option(tr('Toutes catégories'), ''));
    Object.entries(groups).forEach(([k, v]) => sel.append(new Option(tr(v), k)));
    sel.value = all
      ? Object.hasOwn(groups, prev)
        ? prev
        : ''
      : Object.hasOwn(groups, prev)
        ? prev
        : 'custom';
  }
  $('category-filter').setAttribute('aria-label', tr('Catégorie'));
}
const staticNodes = [];
for (const root of document.querySelectorAll('header, .workspace-intro, main, dialog, footer')) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const k = n.nodeValue.trim();
    if (Object.hasOwn(translations, k)) staticNodes.push([n, k, n.nodeValue]);
  }
}
const switcher = button(
  'FR · Français',
  () => {
    lang = lang === 'de' ? 'fr' : 'de';
    onlyFavourites = false;
    $('search').value = '';
    $('category-filter').value = '';
    loadTemplates();
    applyLanguage();
    if (sections.length)
      $('status').textContent =
        lang === 'de'
          ? 'Vorhandene Abschnitte bleiben in ihrer ursprünglichen Sprache.'
          : 'Les passages existants conservent leur langue d’origine.';
  },
  'secondary'
);
switcher.id = 'language-switch';
$('offline').after(switcher);
function applyLanguage() {
  document.documentElement.lang = lang;
  document.title =
    'PoliceReport Studio · ' + (lang === 'de' ? 'Protokollassistent' : 'Assistant de rédaction');
  for (const [n, k, original] of staticNodes) n.nodeValue = original.replace(k, tr(k));
  $('search').placeholder = tr('Rechercher un modèle…');
  $('search').setAttribute('aria-label', tr('Rechercher'));
  $('context-date').placeholder = lang === 'de' ? 'TT.MM.JJJJ' : 'JJ.MM.AAAA';
  $('offline').textContent = tr(cacheState);
  switcher.textContent = lang === 'de' ? 'FR · Français' : 'DE · Deutsch';
  switcher.setAttribute('aria-label', lang === 'de' ? 'Auf Französisch wechseln' : 'Passer en allemand');
  $('cancel').setAttribute('aria-label', tr('Annuler'));
  $('status').textContent = '';
  fillCategories();
  renderPeople();
  renderTemplates();
  renderSections();
  window.updateProofReady?.();
}
function contextValue(f) {
  const k = f.toLowerCase();
  return ['date', 'datum'].includes(k)
    ? $('context-date').value.trim()
    : ['heure', 'uhrzeit'].includes(k)
      ? $('context-time').value.trim()
      : ['lieu', 'ort'].includes(k)
        ? $('context-place').value.trim()
        : '';
}
function sectionValue(s, f) {
  if (f === '@grammaticalForm') return '';
  const k = K(f),
    p = Object.hasOwn(s.persons, k) ? people.find((x) => x.id === s.persons[k]) : null;
  return (p ? p.name : Object.hasOwn(s.values, k) ? s.values[k] : '') || '';
}
function applyContext() {
  let count = 0;
  for (const s of sections)
    for (const f of fields(PRFeatures.activeBody(s))) {
      const v = contextValue(f);
      if (v && !sectionValue(s, f).trim()) {
        s.values[K(f)] = v;
        count++;
      }
    }
  renderSections();
  $('status').textContent = tr('Champs vides complétés : ') + count;
}
function addSection(t) {
  const values = dict();
  for (const f of fields(t.body)) {
    const v = contextValue(f);
    if (v) values[K(f)] = v;
  }
  sections.push({
    id: uid(),
    title: t.title,
    body: t.body,
    values,
    persons: dict(),
    options: dict(),
    grammar: ''
  });
  renderSections();
}
function renderPeople() {
  const box = $('people');
  box.replaceChildren();
  if (!people.length) box.append(el('div', tr('Aucune personne renseignée.'), 'empty'));
  people.forEach((p, i) => {
    const c = el('div', undefined, 'item person-item');
    c.append(
      field(tr('Personne ') + (i + 1), p.name, (v) => {
        p.name = v;
        renderPreview();
        document.querySelectorAll('select[data-person]').forEach((s) => {
          for (const o of s.options) if (o.value === p.id) o.textContent = v || tr('Personne sans nom');
        });
      }),
      button(
        tr('Supprimer'),
        () => {
          people = people.filter((x) => x !== p);
          for (const section of sections)
            for (const [fieldName, id] of Object.entries(section.persons))
              if (id === p.id) {
                delete section.persons[fieldName];
                delete section.values[fieldName];
              }
          renderPeople();
          renderSections();
        },
        'danger small'
      )
    );
    box.append(c);
  });
}
function renderTemplates() {
  const box = $('templates'),
    q = $('search').value.toLowerCase(),
    cat = $('category-filter').value;
  box.replaceChildren();
  $('all-templates').classList.toggle('active', !onlyFavourites);
  $('all-templates').setAttribute('aria-pressed', String(!onlyFavourites));
  $('favorites').classList.toggle('active', onlyFavourites);
  $('favorites').setAttribute('aria-pressed', String(onlyFavourites));
  const visible = templates.filter(
    (t) =>
      (!onlyFavourites || favourites.has(t.id)) &&
      (!cat || safeCategory(t) === cat) &&
      (t.title + ' ' + t.body).toLowerCase().includes(q)
  );
  $('library-count').textContent = visible.length + ' / ' + templates.length + tr(' modèles');
  if (!visible.length) box.append(el('div', tr('Aucun résultat.'), 'empty'));
  visible.forEach((t) => {
    const c = el('article', undefined, 'template-item'),
      h = el('div', undefined, 'template-head'),
      cat = el('span', tr(groups[safeCategory(t)]), 'tag'),
      acts = el('div', undefined, 'template-actions');
    const fav = button(
      favourites.has(t.id) ? '★' : '☆',
      () => toggleFavourite(t),
      'favorite-button' + (favourites.has(t.id) ? ' active' : ''),
      tr(favourites.has(t.id) ? 'Retirer des favoris' : 'Ajouter aux favoris')
    );
    fav.setAttribute('aria-pressed', String(favourites.has(t.id)));
    h.append(el('strong', t.title), fav);
    acts.append(
      button(tr('+ Ajouter'), () => addSection(t), ''),
      button(tr('Modifier'), () => openEditor(t)),
      button(
        tr('Supprimer'),
        () => {
          if (confirm(tr('Supprimer ce modèle ?'))) {
            templates = templates.filter((x) => x !== t);
            favourites.delete(t.id);
            try {
              localStorage.setItem(favKey(lang), JSON.stringify([...favourites]));
            } catch {}
            save();
          }
        },
        'danger'
      )
    );
    c.append(h, cat, acts);
    box.append(c);
  });
}
function isWide(f) {
  return /observation|beobachtung|déclaration|aussage|description|beschreibung|événement|ereignis|instructions|anweisungen|motif|grund|modalit|freitext|texte libre|mitteilung|notification|réaction|reaktion|feststellung|verlauf|hergang|vorgehen|sachverhalt|fahrzeuge|schäden|verletzungen|déroulement|faits|dommages|suite|véhicules/i.test(
    f
  );
}
function renderSections() {
  const box = $('sections');
  box.replaceChildren();
  $('report-count').textContent = countText(
    sections.length,
    'Abschnitt',
    'Abschnitte',
    'passage',
    'passages'
  );
  if (!sections.length)
    box.append(el('div', tr('Aucun passage. Ajoutez un modèle ou un texte libre.'), 'empty'));
  sections.forEach((s, i) => {
    const c = el('article', undefined, 'item section-item'),
      h = el('div', undefined, 'section-head'),
      heading = el('div'),
      acts = el('div', undefined, 'section-actions'),
      inputs = el('div', undefined, 'section-fields'),
      state = el('span', undefined, 'section-state');
    state.dataset.sectionId = s.id;
    heading.append(el('strong', i + 1 + '. ' + s.title, 'section-title'), el('br'), state);
    const up = button('↑', () => move(i, -1), 'secondary', tr('Déplacer vers le haut')),
      down = button('↓', () => move(i, 1), 'secondary', tr('Déplacer vers le bas'));
    up.disabled = !i;
    down.disabled = i === sections.length - 1;
    acts.append(
      up,
      down,
      button(tr('Dupliquer'), () => {
        sections.splice(i + 1, 0, {
          ...s,
          id: uid(),
          values: dict(s.values),
          persons: dict(s.persons),
          options: dict(s.options)
        });
        renderSections();
      }),
      button(
        tr('Retirer'),
        () => {
          sections.splice(i, 1);
          renderSections();
        },
        'danger'
      )
    );
    h.append(heading, acts);
    c.append(h);
    const controls = el('div', undefined, 'section-options');
    if (PRFeatures.hasVariant(s.body)) {
      const l = el('label', tr('Forme grammaticale')),
        sel = el('select');
      sel.append(
        new Option(tr('Choisir…'), ''),
        new Option(tr('Masculin singulier'), 'm'),
        new Option(tr('Féminin singulier'), 'f'),
        new Option(tr('Pluriel masculin / mixte'), 'p'),
        new Option(tr('Pluriel féminin'), 'pf')
      );
      sel.value = s.grammar || '';
      sel.onchange = () => {
        s.grammar = sel.value;
        renderSections();
      };
      l.append(sel);
      controls.append(l);
    }
    for (const name of PRFeatures.options(s.body)) {
      const l = el('label'),
        i = el('input');
      i.type = 'checkbox';
      i.checked = Object.hasOwn(s.options, name) && !!s.options[name];
      i.onchange = () => {
        s.options = dict({ ...s.options, [name]: i.checked });
        renderSections();
      };
      l.append(i, document.createTextNode(name));
      controls.append(l);
    }
    if (controls.children.length) c.append(controls);
    fields(PRFeatures.activeBody(s))
      .filter((f) => f !== '@grammaticalForm')
      .forEach((f) => {
        if (['personne', 'person'].includes(f.toLowerCase()) && people.length) {
          const l = el('label', tr('Personne enregistrée')),
            sel = el('select');
          sel.dataset.person = '';
          sel.append(new Option(tr('Saisie manuelle'), ''));
          people.forEach((p) => sel.append(new Option(p.name || tr('Personne sans nom'), p.id)));
          sel.value = (Object.hasOwn(s.persons, K(f)) && s.persons[K(f)]) || '';
          sel.onchange = () => {
            s.persons[K(f)] = sel.value;
            if (sel.value) delete s.values[K(f)];
            renderSections();
          };
          l.append(sel);
          inputs.append(l);
        }
        if (!people.some((p) => Object.hasOwn(s.persons, K(f)) && p.id === s.persons[K(f)]))
          inputs.append(
            field(
              f,
              Object.hasOwn(s.values, K(f)) ? s.values[K(f)] : '',
              (v) => {
                s.values[K(f)] = v;
                renderPreview();
              },
              isWide(f)
            )
          );
      });
    c.append(inputs);
    box.append(c);
  });
  renderPreview();
}
function move(i, d) {
  const target = i + d;
  if (target < 0 || target >= sections.length) return;
  [sections[i], sections[target]] = [sections[target], sections[i]];
  renderSections();
}
function renderPreview() {
  let missing = 0;
  const result = sections
    .map((s) => {
      const missingFields = new Set();
      const rendered = PRFeatures.activeBody(s).replace(
        /\{\{\s*([^{}]+?)\s*\}\}(\.)?/g,
        (_, raw, dot = '') => {
          const f = raw.trim(),
            v = sectionValue(s, f);
          if (!v.trim()) {
            missingFields.add(f);
            return (
              '[' +
              tr('À compléter : ') +
              (f === '@grammaticalForm' ? tr('Forme grammaticale') : f) +
              ']' +
              dot
            );
          }
          if (dot && /[.?!…]$/.test(v.trimEnd())) return v.trimEnd();
          return v + dot;
        }
      );
      const sectionMissing = missingFields.size;
      missing += sectionMissing;
      const state = document.querySelector('[data-section-id="' + s.id + '"]');
      if (state) {
        state.textContent = sectionMissing
          ? countText(sectionMissing, 'offenes Feld', 'offene Felder', 'champ ouvert', 'champs ouverts')
          : tr('Complet');
        state.classList.toggle('complete', sectionMissing === 0);
      }
      return rendered;
    })
    .join('\n\n');
  rawReport = result;
  if (reviewedSource !== null && rawReport !== reviewedSource) {
    reviewedText = null;
    reviewedSource = null;
    $('status').textContent = tr('Le rapport source a changé ; la révision doit être refaite.');
  }
  const finalText = reviewedText ?? rawReport;
  $('preview').textContent = finalText || tr('Votre texte apparaîtra ici.');
  $('checks').textContent = missing
    ? countText(missing, 'fehlendes Feld', 'fehlende Felder', 'champ manquant', 'champs manquants')
    : sections.length
      ? tr('Champs complétés')
      : tr('Aucun passage');
  $('checks').classList.toggle('incomplete', missing > 0);
  $('checks').classList.toggle('complete', sections.length > 0 && missing === 0);
  const words = finalText.trim() ? finalText.trim().split(/\s+/).length : 0;
  $('stats').textContent =
    countText(words, 'Wort', 'Wörter', 'mot', 'mots') +
    ' · ' +
    countText(finalText.length, 'Zeichen', 'Zeichen', 'caractère', 'caractères') +
    (reviewedText !== null ? ' · ' + (lang === 'de' ? 'Sprachlich überarbeitet' : 'Texte révisé') : '');
  $('open-proof').disabled = !finalText.trim();
  $('copy').disabled =
    $('download').disabled =
    $('download-word').disabled =
      !sections.length || missing > 0 || !finalText.trim();
  renderAudit();
  return finalText;
}
function renderAudit() {
  const issues = PRFeatures.audit(sections, people, sectionValue, fields, lang),
    box = $('audit-box'),
    list = $('audit-list');
  $('audit-summary').textContent =
    tr('Contrôle de cohérence') +
    ' · ' +
    (issues.length
      ? countText(
          issues.length,
          'Hinweis zur Prüfung',
          'Hinweise zur Prüfung',
          'indice à vérifier',
          'indices à vérifier'
        )
      : sections.length
        ? tr('Aucun indice selon les règles disponibles.')
        : '—');
  box.classList.toggle('warning-audit', issues.length > 0);
  list.replaceChildren();
  for (const issue of issues) list.append(el('li', issue));
  if (!issues.length) list.append(el('li', tr('Aucun indice selon les règles disponibles.')));
}
window.proofGetReport = () => renderPreview();
window.proofAcceptText = (text) => {
  reviewedSource = rawReport;
  reviewedText = text;
  renderPreview();
  $('status').textContent = tr('Le texte révisé est utilisé pour la copie et l’export.');
};
let chosenPreset = null,
  chosenParts = new Set();
function renderPresets() {
  const list = $('preset-list'),
    details = $('preset-details');
  list.replaceChildren();
  details.replaceChildren();
  const data = PRFeatures.presets(lang);
  const grid = el('div', undefined, 'preset-grid');
  data.forEach((p) => {
    const b = button(
      p.title,
      () => {
        chosenPreset = p;
        chosenParts = new Set(p.sections.map((_, i) => i));
        renderPresets();
      },
      'secondary' + (chosenPreset?.id === p.id ? ' active' : '')
    );
    grid.append(b);
  });
  list.append(grid);
  if (chosenPreset) {
    for (const [i, s] of chosenPreset.sections.entries()) {
      const l = el('label', undefined, 'preset-choice'),
        c = el('input');
      c.type = 'checkbox';
      c.checked = chosenParts.has(i);
      c.onchange = () => {
        if (c.checked) chosenParts.add(i);
        else chosenParts.delete(i);
        $('insert-preset').disabled = !chosenParts.size;
      };
      l.append(c, document.createTextNode(s.title));
      details.append(l);
    }
  }
  $('insert-preset').disabled = !chosenPreset || !chosenParts.size;
}
$('open-presets').onclick = () => {
  chosenPreset = null;
  chosenParts = new Set();
  renderPresets();
  $('preset-dialog').showModal();
};
$('close-presets').onclick = () => $('preset-dialog').close();
$('insert-preset').onclick = () => {
  if (!chosenPreset) return;
  let added = 0;
  for (const [i, s] of chosenPreset.sections.entries())
    if (chosenParts.has(i)) {
      addSection(s);
      added++;
    }
  $('preset-dialog').close();
  $('status').textContent = countText(
    added,
    'Abschnitt hinzugefügt.',
    'Abschnitte hinzugefügt.',
    'passage ajouté.',
    'passages ajoutés.'
  );
};
function openEditor(t) {
  editing = t || null;
  $('title').value = t?.title || '';
  $('body').value = t?.body || '';
  $('template-category').value = t ? safeCategory(t) : 'custom';
  $('editor').showModal();
}
$('template-form').onsubmit = (e) => {
  e.preventDefault();
  const t = {
    id: editing?.id || uid(),
    title: $('title').value.trim(),
    body: $('body').value.trim(),
    category: $('template-category').value
  };
  if (!valid(t)) return;
  templates = editing ? templates.map((x) => (x === editing ? t : x)) : [...templates, t];
  onlyFavourites = false;
  $('search').value = '';
  $('category-filter').value = t.category;
  save();
  $('editor').close();
};
$('cancel').onclick = () => $('editor').close();
$('new-template').onclick = () => openEditor(null);
$('add-person').onclick = () => {
  people.push({ id: uid(), name: '' });
  renderPeople();
  renderSections();
};
$('search').oninput = renderTemplates;
$('category-filter').onchange = renderTemplates;
$('all-templates').onclick = () => {
  onlyFavourites = false;
  renderTemplates();
};
$('favorites').onclick = () => {
  onlyFavourites = true;
  renderTemplates();
};
$('add-free').onclick = () =>
  addSection({
    title: tr('Texte libre'),
    body: lang === 'de' ? '{{Freitext}}' : '{{Texte libre du rapport}}'
  });
$('apply-context').onclick = applyContext;
function clearReport() {
  people = [];
  sections = [];
  reviewedText = null;
  reviewedSource = null;
  rawReport = '';
  window.resetProof?.();
  for (const id of ['context-date', 'context-time', 'context-place']) $(id).value = '';
  renderPeople();
  renderSections();
  $('status').textContent = '';
}
$('open-privacy').onclick = () => $('privacy-dialog').showModal();
$('close-privacy').onclick = $('close-privacy-bottom').onclick = () => $('privacy-dialog').close();
window.addEventListener('pagehide', () => {
  clearReport();
  $('search').value = '';
  $('title').value = '';
  $('body').value = '';
  editing = null;
  if ($('editor').open) $('editor').close();
});
window.addEventListener('beforeunload', (e) => {
  if (sections.length || people.length) {
    e.preventDefault();
    e.returnValue = '';
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) clearReport();
});
$('reset').onclick = () => {
  if (
    (!sections.length &&
      !people.length &&
      !$('context-date').value &&
      !$('context-time').value &&
      !$('context-place').value) ||
    confirm(tr('Effacer le rapport et les personnes de cette session ?'))
  ) {
    clearReport();
  }
};
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = el('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function rtf(text) {
  let escaped = '';
  for (const ch of text) {
    if (ch === '\n') escaped += '\\par\n';
    else if (ch === '\\' || ch === '{' || ch === '}') escaped += '\\' + ch;
    else if (ch.charCodeAt(0) > 127) {
      for (let i = 0; i < ch.length; i++) {
        let n = ch.charCodeAt(i);
        escaped += '\\u' + (n > 32767 ? n - 65536 : n) + '?';
      }
    } else escaped += ch;
  }
  return '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs24 ' + escaped + '}';
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(renderPreview());
    $('status').textContent = tr('Texte copié.');
  } catch {
    $('status').textContent = tr('Copie indisponible. Sélectionnez le texte manuellement.');
  }
};
$('download').onclick = () => {
  download(
    lang === 'de' ? 'protokoll-fiktiv.txt' : 'rapport-fictif.txt',
    renderPreview(),
    'text/plain;charset=utf-8'
  );
  $('status').textContent = tr('Téléchargement préparé.');
};
$('download-word').onclick = () => {
  download(
    lang === 'de' ? 'protokoll-fiktiv.rtf' : 'rapport-fictif.rtf',
    rtf(renderPreview()),
    'application/rtf'
  );
  $('status').textContent = tr('Téléchargement préparé.');
};
$('export').onclick = () =>
  download('models-police-report-' + lang + '.json', JSON.stringify(templates, null, 2), 'application/json');
$('restore').onclick = () => {
  const defaults = [...(lang === 'de' ? deDefaults : frDefaults), ...PRFeatures.smart[lang]],
    missing = defaults.filter((d) => !templates.some((t) => t.id === d.id));
  if (!missing.length) {
    $('status').textContent =
      lang === 'de'
        ? 'Alle Standardvorlagen sind bereits vorhanden.'
        : 'Tous les modèles standard sont déjà présents.';
    return;
  }
  if (
    !confirm(
      lang === 'de'
        ? 'Gelöschte Standardvorlagen wiederherstellen?'
        : 'Rétablir les modèles standard supprimés ?'
    )
  )
    return;
  templates = [...templates, ...missing.map((t) => ({ ...t }))];
  onlyFavourites = false;
  $('search').value = '';
  $('category-filter').value = '';
  save();
  $('status').textContent = countText(
    missing.length,
    'Vorlage wiederhergestellt.',
    'Vorlagen wiederhergestellt.',
    'modèle rétabli.',
    'modèles rétablis.'
  );
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const f = $('file').files[0];
    if (!f || f.size > 1000000) throw Error();
    const a = JSON.parse(await f.text());
    if (!Array.isArray(a) || a.length > 200 || !a.every(valid)) throw Error();
    const fresh = a
      .filter((t) => !templates.some((x) => x.title === t.title && x.body === t.body))
      .map((t) => ({ id: uid(), title: t.title, body: t.body, category: safeCategory(t) }));
    if (!fresh.length) {
      $('status').textContent = tr('Aucun nouveau modèle (déjà présents).');
      $('file').value = '';
      return;
    }
    templates = [...templates, ...fresh];
    onlyFavourites = false;
    $('search').value = '';
    $('category-filter').value = '';
    save();
    $('status').textContent = tr('Modèles importés.');
  } catch {
    $('status').textContent = tr('Fichier JSON invalide.');
  }
  $('file').value = '';
};
loadTemplates();
applyLanguage();
const releaseCache = PR_RELEASE.cache,
  releaseFiles = PR_RELEASE.assets;
window.policeReportReleaseReady = async () => {
  try {
    if (!(await caches.has(releaseCache))) return false;
    const c = await caches.open(releaseCache);
    return (await Promise.all(releaseFiles.map((path) => c.match(new URL(path, location.href).href)))).every(
      (r) => r?.ok
    );
  } catch {
    return false;
  }
};
async function checkOffline() {
  const ready = await window.policeReportReleaseReady();
  cacheState = ready ? 'Cache hors ligne prêt' : 'Préparation du cache hors ligne…';
  $('offline').textContent = tr(cacheState);
  $('offline').classList.toggle('pending', !ready);
  return ready;
}
if ('serviceWorker' in navigator) {
  let probes = 0;
  const timer = setInterval(async () => {
    if ((await checkOffline()) || ++probes > 180) clearInterval(timer);
  }, 1000);
  checkOffline();
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then(() => navigator.serviceWorker.ready)
    .then(checkOffline)
    .catch(() => {
      cacheState = 'Cache hors ligne incomplet';
      $('offline').textContent = tr(cacheState);
      $('offline').classList.add('pending');
    });
} else {
  cacheState = 'Mode local · cache indisponible';
  $('offline').textContent = tr(cacheState);
  $('offline').classList.add('pending');
}
