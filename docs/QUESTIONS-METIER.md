# Questions métier et points à arbitrer

> Chaque point décrit un comportement du legacy v1.6 qui semble faux, incomplet ou ambigu.
> **Règle appliquée en attendant une décision : le comportement legacy est conservé à l'identique** (parité à 100 %).
> Pour chaque question : le constat, une proposition et ce qu'il faudrait décider.
> Réponse attendue : « garder », « corriger comme proposé » ou une autre consigne.

| # | Sujet | Impact | Proposition |
|---|---|---|---|
| Q1 | Fichiers tabulés mal lus | Import | **Corrigé en phase 2** (technique, sans effet sur les fixtures) |
| Q2 | Champ « famille » alimenté par « Code comptable » | C2/C3, C4, D7/D8 | À confirmer |
| Q3 | F6 : un seul délai au lieu de 3 j / 8 j | F6 (désactivée par défaut) | Garder, ajouter un second seuil plus tard |
| Q4 | C6 : plafond 381,12 € sans source | C6 (désactivée par défaut) | Trouver la source |
| Q5 | N15 : priorité des opérateurs | N15 | À confirmer |
| Q6 | S5 : les majorations comptent comme des actes | S5 | À confirmer |
| Q7 | S8 et S10 levées sans la colonne nécessaire | S8, S10 | Passer en « colonne requise » |
| Q8 | S11 jamais active | S11 | Garder (DA2 couvre le cas) |
| Q9 | MD12 : la branche TE2 ne compte jamais | MD12 | Garder |
| Q10 | AN1 : condition « même praticien » toujours vraie | AN1 | À confirmer |
| Q11 | PM11 n'utilise pas l'historique | PM11 | Ajouter l'historique |
| Q12 | Contrôles ODF : TO seulement, pas ORT | O1–O12 | À confirmer |
| Q13 | Format des nombres dans les messages | Affichage | **Appliqué en phase 4** : le moteur garde le texte legacy (parité), l'interface et les exports affichent « 12,50 » |
| Q14 | Import d'une CCAM ameli : type d'acte perdu | IM1–IM9 | **Résolu en phase 2** (voir plus bas) |
| Q15 | Fériés : métropole seulement | F6, N9, MD4 | Garder (limite connue) |
| Q16 | Dates des fichiers Excel mal lues par le legacy | O1, O3, O4, M1, M3… | **Corrigé en phase 2** |
| Q17 | Tarifs NGAP modifiés : « toutes dates » ou datés | NT1, NT2 | Valeurs datées ; **reprise v1.6 (phase 4)** à la date de la plus ancienne valeur livrée du code — à confirmer |

---

## Q1 — Fichiers tabulés lus avec le mauvais séparateur
**Constat.** Le séparateur est `;` si le nombre de `;` ≥ le nombre de `,` sur la 1re ligne. Un fichier tabulé sans `;` ni `,` donne 0 ≥ 0 et il est découpé sur `;` : une seule colonne, import impossible.
**Proposition.** Choisir le séparateur le plus fréquent parmi `;`, tabulation et `,`, avec `;` en cas d'égalité. Aucun effet sur les fixtures (toutes en `;`).
**À décider.** Correction technique sans effet sur les règles : je propose de l'appliquer directement.

## Q2 — « Famille » = « Code comptable » dans Veasy
**Constat.** Le champ interne `famille` a pour alias `code_comptable, famille_acte`. Sur un export Veasy, il prend donc la colonne **« Code comptable »**, alors qu'une colonne **« Famille »** existe aussi (alias absent). Ce champ sert à reconnaître l'orthodontie et la prothèse (motifs `ORTHO|PROTH|ODF|PFC|IMP`) pour C2/C3, C4, D7/D8.
**À décider.** Quelle colonne Veasy contient ces motifs : « Code comptable », « Famille » ou « Code regroupement » ? Si c'est « Famille », il faut ajouter l'alias `famille`. Cela changerait des résultats, donc ce sera un écart documenté.

## Q3 — F6 : un seul délai de transmission
**Constat.** Le libellé indique « 3 jours ouvrés en paiement direct, 8 en tiers payant ». Le code applique un seul seuil (`P.delai`, 8 par défaut) quel que soit le mode de paiement. Le repli `|| 30` du code n'est jamais utilisé, puisque la valeur par défaut est 8.
**Proposition.** Garder le seuil unique pour la parité. Plus tard, ajouter un second seuil appliqué quand le tiers payant est absent (la règle est désactivée par défaut).

## Q4 — C6 : plafond de 381,12 € codé en dur
**Constat.** Pour un TO 90 en pré-chirurgie, **ou chez un patient de 16 ans ou plus**, le maximum C2S est fixé à 381,12 €. Ce montant ne figure ni dans `C2SODF`, ni dans les commentaires, ni dans les sources citées. De plus, la condition « 16 ans ou plus » s'applique même sans pré-chirurgie.
**À décider.** Quelle est la source de ce montant (arrêté du 23/02/2024 ?) et faut-il exiger la pré-chirurgie ? En attendant, la valeur passe dans `data-seed/c2s-odf.json` avec la mention « valeur reprise du legacy v1.6, source à confirmer ».

## Q5 — N15 : priorité des opérateurs
**Constat.** Le code est `spec = L.find(x => x.code==='Z' && !['MG','MS','STOMATO'].includes(x.spe) || ['CSD','VSD','ACD'].includes(x.code))`. Il se lit « (Z hors médecin) ou CSD/VSD/ACD ». C'est probablement l'intention, mais l'absence de parenthèses laisse un doute.
**À décider.** Confirmer cette lecture. Elle est conservée.

## Q6 — S5 : majorations et forfaits comptés comme des actes NGAP
**Constat.** S5 (« CCAM + NGAP hors TO : plus de 2 actes tarifés ») compte toute ligne NGAP qui n'est ni TO, ni une consultation, ni SNP. Les majorations (MCS, MCG, F, MN…), les forfaits C2S (FDO, FDA…) et les IK sont donc comptés comme des actes. Exemple : un acte CCAM, une majoration F et un IK donnent 3 actes et lèvent S5.
**À décider.** Faut-il exclure les majorations (liste `MAJ`) et les forfaits du décompte ?

## Q7 — S8 et S10 levées sans la colonne nécessaire
**Constat.** S8 (« SNP sans régulation ») et S10 (« CXD sans handicap renseigné ») ne vérifient pas que la colonne existe. Sur un export Veasy, qui n'a pas ces colonnes, **chaque SNP et chaque CXD est signalé**. À l'inverse, D3, D4, D5, O1 et O9 ne s'appliquent que si la colonne est présente.
**Proposition.** Ajouter `needs: ['regule']` et `needs: ['handicap']`. La règle serait alors marquée « non évaluée faute de colonne » dans l'interface, comme le prévoit le cahier des charges (§5.1). Cela change des résultats, donc ce sera un écart documenté.

## Q8 — S11 inactive en pratique
**Constat.** S11 (deux détartrages HBJD001 à taux plein) n'est évaluée que si **aucune CCAM n'est chargée**. Or la CCAM est embarquée : S11 ne se déclenche jamais, et c'est DA2 qui couvre le cas avec le référentiel.
**Proposition.** Garder ce comportement (règle de secours). Le documenter dans l'écran Règles (« active seulement sans référentiel CCAM »).

## Q9 — MD12 : la téléexpertise TE2 n'est jamais comptée
**Constat.** Le décompte ne porte que sur les codes de `CONSULT`. TE2 n'en fait pas partie, donc la branche `|| r.code==='TE2'` est du code mort.
**Proposition.** Garder ce comportement : la téléexpertise n'est pas une téléconsultation au sens du seuil de 20 %. Supprimer la branche morte en le documentant.

## Q10 — AN1 : « même praticien » toujours vrai
**Constat.** AN1 cherche, dans la **séance**, un autre acte du même praticien que le geste d'anesthésie. Or la séance est définie par patient, jour **et praticien** : tous ses actes ont le même praticien. AN1 se déclenche donc dès qu'un geste 18.01 accompagne un autre acte CCAM du même praticien, ce qui est bien l'intention. En revanche, le cas « anesthésie par un autre praticien » ne peut jamais être vu (ce n'est pas un problème).
**À décider.** Confirmer. Aucun changement proposé.

## Q11 — PM11 (verrues plantaires) ignore l'historique
**Constat.** « Plus de 4 séances pour un patient » est compté uniquement dans l'export du jour. Les autres limites de fréquence (V2, MD9, MD19, PK1, PO1) utilisent l'historique.
**Proposition.** Compter l'historique, mais avec une fenêtre à préciser (le texte NGAP parle de séances par traitement). En attendant : comportement legacy.

## Q12 — Contrôles ODF : TO seulement, pas ORT
**Constat.** Le bloc O1–O11 ne s'applique qu'à `TO` (chirurgien-dentiste). `ORT` (médecin) en est exclu, alors que C6, C7, H7 et H8 traitent TO et ORT ensemble.
**À décider.** Faut-il appliquer les règles ODF à ORT ?

## Q13 — Format des nombres dans les messages
**Constat.** Les messages du legacy utilisent `toFixed(2)`, avec un point décimal (« 193.50 € »). Cela contredit l'exigence « montants au format français ».
**Proposition.** Le moteur produit des messages **structurés** (gabarit + valeurs). L'interface les affiche au format français (« 193,50 € »). Le test de parité compare les identifiants de règle, les lignes et les valeurs, pas la ponctuation.

## Q14 — Import d'une CCAM : le type d'acte est perdu
**Constat.** La CCAM embarquée (`ccam.json`) contient un champ « type d'acte » (`mod` : E échographie, S scanner, I IRM, R radio, N endoscopie, L médecine nucléaire, V radiologie vasculaire, P, M, T). Les règles IM1–IM9 en dépendent. La fonction d'import d'un xls ameli (`ccamFrom`) ne produit pas ce champ, ni `t2` ni `exo`. Après une mise à jour de la CCAM par l'utilisateur, ces règles deviennent muettes sans aucun signal.
**Proposition.** En phase 2, retrouver dans `docs/sources/ccam-v84.xls` la colonne d'où vient `mod` et produire le format complet. Contrôle : le résultat doit être identique à `legacy/ccam.json` sur la v84.
**À décider.** Si l'origine du champ ne se retrouve pas dans le xls, comment ce `ccam.json` a-t-il été produit ?

**Résolution (phase 2).** Le fichier ameli n'a pas de colonne « type d'acte ». Ce champ a été produit par l'outil de conversion du legacy, que nous n'avons pas. Il dépend presque entièrement de la rubrique : sur 1 416 sous-paragraphes, 15 seulement sont ambigus, et ils mélangent uniquement médecine nucléaire ou anatomopathologie avec « rien ».
- Le type d'acte de chaque code v84 est conservé comme donnée (`data-seed/ccam-types-actes.json`).
- Pour un code nouveau d'une version ultérieure, le type est déduit de sa rubrique quand elle n'est pas ambiguë. Le nombre de types déduits est affiché à l'import.
- Vérification automatisée : la conversion de `ccam-v84.xls` est **identique** à `legacy/ccam.json` (8 261 codes, tous les champs).

## Q16 — Dates des fichiers Excel
**Constat.** Le legacy lisait les fichiers Excel avec `cellDates`, puis convertissait chaque cellule en texte avec `String(date)`, ce qui donne « Fri Dec 04 2026 … ». Seules la date des soins, la date de naissance et la date de facture étaient relues correctement. Les dates d'accord préalable, de début ODF et de fin de droits AMO/AMC d'un fichier Excel étaient donc ignorées, et les règles O1, O3, O4, M1, M3 restaient muettes ou fausses.
**Correction appliquée.** Toute cellule Excel au format date est convertie en `JJ/MM/AAAA` (et en `HH:MM` pour une heure seule) avant normalisation. C'est sans effet sur les fixtures, qui sont en CSV, donc sans effet sur la parité. Cet écart est documenté et volontaire.

## Q17 — Tarifs NGAP saisis par le centre
**Constat.** Dans le legacy, une valeur saisie remplace la valeur intégrée **pour toutes les dates**. Le cahier des charges demande des « tarifs datés et modifiables ». La nouvelle version enregistre donc une valeur saisie **avec sa date d'effet et sa source** : elle s'applique à partir de cette date, et les valeurs livrées restent dans l'historique.
**À décider (pour la migration v1.6, phase 5).** Proposition : une valeur personnalisée de la v1.6 est reprise avec la date d'effet de la plus ancienne valeur livrée pour ce code. Elle s'applique alors à toutes les dates couvertes, ce qui reproduit le comportement de la v1.6.

## Q15 — Jours fériés : métropole seulement
**Constat.** Le calcul des jours fériés ignore le Vendredi saint et le 26 décembre (Alsace-Moselle), ainsi que les fériés des DROM.
**Proposition.** Garder ce comportement et l'afficher dans « À propos » (les tarifs DROM sont déjà hors périmètre). Un paramètre « Alsace-Moselle » pourra être ajouté plus tard.

## Q18 — Fichier d'antécédents du dossier patient : format
**Constat.** Le format du fichier n'est pas encore connu : ni le logiciel qui le produit, ni ses colonnes, ni son contenu (antécédents médicaux, actes notés au dossier, schéma dentaire…). Il est importé une première fois sur les 12 derniers mois, puis mis à jour régulièrement.
**Fait en attendant.**
- Chaque import **s'ajoute** aux antécédents déjà connus ; une ligne identique n'est enregistrée qu'une fois.
- Colonnes reconnues par des alias courants : n° de dossier (indispensable), date, type ou catégorie, libellé, dent, code. Il faut au moins le type, le libellé ou le code.
- Les colonnes peuvent être choisies à la main (écran Antécédents) ; le choix est retenu pour les fichiers suivants.
**À décider.**
- Fournir l'en-tête réel du fichier (comme `docs/veasy-entete-colonnes.txt`) pour fixer la reconnaissance.
- Les antécédents de plus de 12 mois doivent-ils être purgés ? Aujourd'hui, ils sont conservés : une dent extraite le reste.

## Q19 — Contrôles liés aux antécédents (règles AT1 et AT2, propres à la refonte)
**Constat.** Ces contrôles n'existent pas dans le legacy. Aucune source réglementaire ne fixe leur contenu. Ils sont donc **réglables** et marqués « Nouveau » dans l'écran Règles.
- **AT1** (Alerte) : un soin des familles HBMD, HBFD, HBGD, HBBD ou HBFA (les mêmes que H1) porte sur une dent qu'un antécédent **antérieur** ou non daté note absente. Une dent est notée absente par un mot de la liste du centre (par défaut : extraction, extraite, avulsion, absente, agénésie) ou par un code d'avulsion. Les prothèses sur dent absente ne sont pas signalées.
- **AT2** (Info) : le patient a au dossier un antécédent qui contient un mot de la liste du centre (par défaut, liste d'exemple : ALD, grossesse, allergie, anticoagulant). Un seul point par patient, qui cite les antécédents trouvés, à rapprocher de la facturation.
**À décider.**
- Quelles incohérences précises faut-il bloquer (exemples : ALD sans exonération, acte contre-indiqué) ?
- Avec quelle gravité ?
- Quels mots ou codes servent de référence ?
