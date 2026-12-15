'use strict';
// Default templates, UI translations and category data (no DOM access).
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
Object.assign(translations, {
  'Enregistrer le brouillon': 'Entwurf speichern',
  'Option : le brouillon, activé explicitement, est enregistré chiffré dans ce navigateur pendant 24 heures au plus ; il est supprimé en désactivant l’option ou avec « Nouveau rapport ». Ce chiffrement ne protège pas contre une personne qui utilise ce profil de navigateur.':
    'Optional: Der ausdrücklich aktivierte Entwurf wird höchstens 24 Stunden verschlüsselt in diesem Browser gespeichert; er wird beim Deaktivieren oder über „Neues Protokoll“ gelöscht. Die Verschlüsselung schützt nicht vor Personen, die dieses Browserprofil nutzen.'
});
Object.assign(translations, { 'Importer (session seulement)': 'Import (nur Sitzung)' });
Object.assign(translations, {
  'Rédiger un rapport': 'Bericht schreiben',
  'Formulaires Word': 'Word-Formulare'
});
