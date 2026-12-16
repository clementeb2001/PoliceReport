'use strict';
// Standard-Bausteine (DE/FR). Gelten nur, bis eigene Bausteine im Browser gespeichert sind.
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
  ['Freier chronologischer Eintrag', 'Am {{Datum}} um {{Uhrzeit}} ereignete sich in {{Ort}} Folgendes: {{Ereignis}}.']
].map(([title, body], i) => ({ id: 'de-base-' + i, title, body }));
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
const smartDefaults = {
  de: [
    {
      id: 'smart-de-identity',
      title: 'Identitätsüberprüfung · mit optionalen Angaben',
      category: 'identity',
      body: 'Am {{Datum}} um {{Uhrzeit}} wurde in {{Ort}} die Identität von {{Person}} überprüft. Identitätsnachweis: {{Dokument}}. Ergebnis: {{Ergebnis}}.[[?Weitere Feststellungen]] Weitere Feststellungen: {{Feststellungen}}.[[/]][[?Dokument übergeben]] Übergebenes Dokument: {{Übergebenes Dokument}}.[[/]]'
    },
    {
      id: 'smart-de-notice',
      title: 'Mitteilung · grammatische Form',
      category: 'communication',
      body: '[[form:Der Betroffene|Die Betroffene|Die Betroffenen]] {{Person}} [[form:erhielt|erhielt|erhielten]] am {{Datum}} um {{Uhrzeit}} folgende Mitteilung: {{Mitteilung}}.[[?Reaktion dokumentieren]] Reaktion: {{Reaktion}}.[[/]]'
    },
    {
      id: 'smart-de-statement',
      title: 'Angaben der betroffenen Person(en)',
      category: 'communication',
      body: '[[form:Der Betroffene|Die Betroffene|Die Betroffenen]] {{Person}} [[form:gab|gab|gaben]] am {{Datum}} um {{Uhrzeit}} folgende Angaben zu Protokoll: {{Aussage}}.[[?Ergänzung aufgenommen]] Ergänzung: {{Ergänzung}}.[[/]]'
    }
  ],
  fr: [
    {
      id: 'smart-fr-identity',
      title: 'Vérification d’identité · mentions facultatives',
      category: 'identity',
      body: 'Le {{date}} à {{heure}}, à {{lieu}}, il a été procédé à la vérification de l’identité de {{personne}}. Document : {{document}}. Résultat : {{résultat}}.[[?Constatations supplémentaires]] Constatations supplémentaires : {{constatations}}.[[/]][[?Document remis]] Document remis : {{document remis}}.[[/]]'
    },
    {
      id: 'smart-fr-notice',
      title: 'Notification · accord grammatical',
      category: 'communication',
      body: '[[form:L’intéressé|L’intéressée|Les intéressés|Les intéressées]] {{personne}} [[form:a reçu|a reçu|ont reçu]] le {{date}} à {{heure}} la notification suivante : {{notification}}.[[?Documenter la réaction]] Réaction : {{réaction}}.[[/]]'
    },
    {
      id: 'smart-fr-statement',
      title: 'Déclarations de la ou des personnes',
      category: 'communication',
      body: '[[form:L’intéressé|L’intéressée|Les intéressés|Les intéressées]] {{personne}} [[form:a déclaré|a déclaré|ont déclaré]] le {{date}} à {{heure}} ce qui suit : {{déclaration}}.[[?Complément recueilli]] Complément : {{complément}}.[[/]]'
    }
  ]
};
