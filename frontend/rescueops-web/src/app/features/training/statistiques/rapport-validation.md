# Rapport de validation — exports et impression Statistiques MS6

Date : 27 décembre 2026<br>
Branche : `feature/ms-training`<br>
Commit de référence inchangé : `6c202628c13e180244f0db4f42224fb2f992a2a3`

## Corrections livrées

- Les deux actions CSV sont distinctes : synthèse avec séries temporelles, puis détail par formation. Chaque clic lance un seul téléchargement. Le détail récupère séquentiellement toutes les pages autorisées (`size=100`) et refuse un export incomplet ou incohérent.
- Les CSV sont produits avec séparateur `;`, décimales françaises, valeurs nulles distinctes de zéro, BOM UTF-8 et protection contre les formules. Le message d’aide indique l’import UTF-8 / point-virgule pour les anciennes versions d’Excel.
- L’impression construit un document autonome dans une iframe temporaire. Il contient une mise en page A4 paysage, les six KPI, des graphiques SVG statiques, l’analyse pédagogique et certifications et le tableau complet. Les contenus dynamiques sont échappés. Le rapport ne dépend pas du redimensionnement des instances ECharts.
- Le total du donut est ancré explicitement au centre géométrique du graphique avec un groupe ECharts local; le rendu SVG vérifie aussi les totaux à 1, 2 et 3 chiffres, les thèmes et le redimensionnement.
- Pour un catalogue vide, les parts du donut sont indiquées « — » plutôt que 0 %, qui suggérerait un calcul défini sur un total nul.

## Contrôles CSV réels

Les deux fichiers de validation générés à partir du sérialiseur de production ont été inspectés en octets : synthèse `4 780` octets et détail `654` octets; chacun commence par `EF BB BF`. Les tests vérifient aussi le Blob `text/csv;charset=utf-8`, l’échappement des guillemets, point-virgules et retours à la ligne, les accents, les formules, zéro et « Non calculable ».

Les deux fichiers ont été ouverts directement dans Excel 16, sur la configuration française. Excel a lu le score `82,5` comme nombre (`Double`, valeur 82,5). Le champ de détail synthétique `Formation; "Sécurité"` avec un retour à la ligne et `Évaluation` est resté intact dans une cellule. La synthèse s’ouvre en 37 lignes / 9 colonnes et le détail en 2 lignes / 22 colonnes. Ces fichiers et le jeu d’essai ne contiennent pas de données réelles.

L’import via l’assistant « Données → À partir d’un fichier texte/CSV », UTF-8 et séparateur point-virgule, n’a pas été validé sur une ancienne version d’Excel. L’ouverture directe dans Excel 16 est validée.

## Contrôles du rapport imprimable

La page est maintenant fixée explicitement à `297 × 210 mm` (A4 paysage). Un graphique statique des inscriptions par intervalle API occupe l’espace après les KPI et la synthèse catalogue/sessions. Il conserve chaque point, marque les zéros à la base et expose toutes les dates et valeurs dans sa description accessible. Aucune interpolation ni agrégation n’est appliquée.

Les sections pédagogie/certifications et tableau commencent chacune sur une nouvelle page; les graphiques par formation restent groupés par 12. Le tableau conserve toutes ses lignes, un en-tête répétable (`table-header-group`), des lignes non coupées et une taille de texte portée à 7 pt.

Avec un jeu synthétique de 53 intervalles et 14 formations, Edge a produit un PDF de `252 065` octets et **4 pages**. Les quatre pages ont une boîte média de `841,92 × 594,96 pt`, soit A4 paysage. Le rendu HTML Edge a été inspecté sur l’ensemble du document : graphique temporel, graphiques pédagogiques/certifications et les 14 lignes du tableau sont visibles sans chevauchement ni débordement horizontal.

Les tests couvrent l’ordre et la séparation des sections, la conservation des 53 points dont les zéros, les KPI, le tableau complet, l’échappement HTML et le chargement du `srcdoc` dans l’iframe simulée. Le parcours d’impression depuis une session RescueOps authentifiée n’a pas pu être vérifié : la route réelle redirige vers la connexion. Le PDF a été généré dans Edge et ses dimensions/pages contrôlées, mais le rendu visuel individuel des quatre pages du PDF et le dialogue d’impression interactif restent à vérifier manuellement.

## Audit npm en lecture seule

L’audit en ligne du lockfile courant, via `https://registry.npmjs.org/`, a signalé **2 dépendances transitives de développement** :

- `css-what@8.0.0`, gravité modérée, vulnérable jusqu’à `8.0.0` (`<8.1.0`). Les avis signalent notamment l’échappement de délimiteurs CSS et des débordements de pile sur des sélecteurs profondément imbriqués. Chemin : `@angular/build → beasties → css-select → css-what`.
- `domutils@4.0.2`, gravité haute, vulnérable jusqu’à `4.0.2`. Les avis portent surtout sur une consommation CPU excessive et des débordements de pile avec des arbres HTML profondément imbriqués ou très larges. Chemin : `@angular/build → beasties → css-select/htmlparser2 → domutils`.

Ces paquets ne sont pas des dépendances directes ni chargés dans le bundle navigateur; ils font partie de la chaîne Angular de build. Les traitements de contenu hostile peuvent toutefois représenter un risque pour les outils de build. L’audit a indiqué des correctifs disponibles; aucun correctif, mise à jour ou changement de lockfile n’a été appliqué. L’audit hors ligne utilisant les métadonnées déjà en cache indiquait 0 vulnérabilité, alors que la consultation en ligne a retourné les deux signalements ci-dessus.

La route Angular réellement ouverte dans Edge redirige vers la connexion. L’impression depuis une session RescueOps authentifiée, le dialogue d’impression interactif et l’examen visuel individuel de chacune des 3 pages PDF restent donc à contrôler manuellement. Le rendu HTML et les dimensions / nombre de pages du PDF ont été vérifiés; ces vérifications ne prouvent pas le parcours iframe complet avec une session connectée.

## Tests et build

- Tests ciblés du rapport imprimable : **1 fichier, 5 tests réussis**.
- Suite Angular complète hors ligne : **46 fichiers, 305 tests réussis**.
- Build Angular de production hors ligne : **réussi**.
- Les tests émettent les avertissements jsdom attendus sur `HTMLCanvasElement.getContext()` non implémenté; ils ne font échouer aucun test.
- Bundle initial : **389,86 kB brut**, **103,33 kB transféré**.
- Chunk lazy `statistiques-page` : **742,87 kB brut**, **207,39 kB transféré**.
- Le budget CSS existant reste inchangé. Avertissement existant : SCSS de la page à **12,27 kB** pour une cible de **10,00 kB**, sous le seuil d’erreur de **16 kB**.
- `git diff --check` ne signale pas d’erreur de contenu.

## Périmètre Git et ressources

Les modifications de cette phase sont limitées à `frontend/rescueops-web/src/app/features/training/statistiques/` et à ses tests. Aucun backend, style global, contrat API, budget Angular ni dépendance n’a été modifié dans cette phase. Les modifications locales préexistantes restent préservées; aucun fichier n’a été indexé et aucun commit n’a été créé.

Au dernier contrôle : branche `feature/ms-training`, HEAD `6c202628c13e`, index vide, `15,21 Gio` libres sur C: et `58,3 %` de mémoire engagée. Les tests et le build ont utilisé `D:\Temp` et `D:\npm-cache` en mode npm hors ligne. L’audit npm a été réalisé séparément en lecture seule, sans `npm audit fix`.

## Phase 7.2.I — Export Excel professionnel

Date : 27 décembre 2026<br>
Branche : `feature/ms-training`<br>
Commit de référence préservé : `6c202628c13e180244f0db4f42224fb2f992a2a3`

### Implémentation

- Ajout de `@office-kit/xlsx@0.28.1` en version exacte, depuis `https://registry.npmjs.org/`, avec cache `D:\npm-cache`. Le paquet est sous licence MIT. Son intégrité verrouillée est `sha512-h258e1OHx8dc3I4Y7vicFgmKYnuvctem4Qgt81crfxXfEcwa3V+IUP3YRDxDTO4yEqgan1c7oqFUCJzI/2jbag==`. `npm audit signatures` a terminé avec le code 0, zéro signature invalide/manquante et a vérifié la provenance SLSA du paquet principal.
- Dépendances du paquet : `fflate@0.8.4` (MIT), `saxes@6.0.0` (ISC) et `xmlchars@2.2.0` (MIT, transitif de `saxes`). `saxes` et `xmlchars` étaient déjà présents; leurs versions n’ont pas bougé. Le lockfile ajoute uniquement `@office-kit/xlsx` et `fflate`; les 445 entrées déjà verrouillées gardent leur version et aucune autre spécification directe n’a changé. Les indicateurs `dev` de `saxes` et `xmlchars` ont été retirés car ils sont maintenant aussi nécessaires à l’exécution de l’export.
- Le bouton Excel charge `statistiques-xlsx.ts` via `import()` au clic. Le classeur contient les feuilles `Synthèse`, `Évolution` et `Formations`, tous les 21 indicateurs globaux, les intervalles API sans agrégation et les indicateurs complets des formations récupérées par les pages autorisées de taille 100. Les filtres appliqués sont conservés.
- Les dates sont des valeurs de date Excel, les mesures sont numériques, les taux utilisent un format Excel en pourcentage, les zéros restent numériques et les `null` restent des cellules vides expliquées par une légende. Les titres utilisateur sont écrits explicitement comme texte; un titre commençant par `=` n’est pas une formule.
- Les feuilles ont des en-têtes formatés, filtres, volets figés, largeurs adaptées, retour à la ligne pour les titres et lignes alternées. L’en-tête propose `Exporter Excel`, `Rapport PDF` et le menu clavier CSV contenant les deux actions existantes. Le code du générateur CSV et celui du rapport imprimable n’ont pas été modifiés.

### Vérification du classeur

`D:\Temp\rescueops-statistiques-validation.xlsx` a été généré avec 53 intervalles, 125 formations, des accents, guillemets, séparateurs, retours à la ligne, un texte ressemblant à une formule, des zéros et des valeurs non calculables.

Excel 16.0 l’a ouvert en lecture seule sans boîte de réparation. Les trois feuilles étaient présentes; Excel a lu les 53 intervalles et les 125 formations, dont `formation-125`. Le taux `0,75` est affiché `75,0 %`, les dates ont le format local `jj/mm/aaaa`, le zéro reste `0`, la valeur non calculable est vide et le texte `=HYPERLINK(...)` n’est pas une formule. Le filtre automatique est présent et la colonne Formation a une largeur d’environ 51 caractères.

Le contrôle ZIP/OOXML trouve `[Content_Types].xml`, `xl/workbook.xml`, les trois parties de feuille et `xl/styles.xml`. Le classeur a aussi été relu par le parseur de la bibliothèque. La pagination d’export est couverte par un test de deux pages et la génération reçoit l’intégralité des formations avant de créer la feuille. Les pages API ne fournissent pas d’instantané transactionnel commun; cette limite est signalée dans le classeur et dans l’état d’export.

### Tests et build

- Tests ciblés Statistiques, incluant CSV, PDF, menu et export XLSX : **5 fichiers, 45 tests réussis**.
- Suite Angular complète hors ligne : **47 fichiers, 311 tests réussis**.
- Build Angular de production hors ligne (`ng build --stats-json`) : **réussi**; aucun budget n’a été relevé.
- Bundle initial : `390 211` octets bruts, environ `103 529` octets Brotli (390,21 kB / 103,53 kB transférés).
- Chunk asynchrone `statistiques-xlsx` : `245 076` octets bruts, `59 745` octets Brotli (245,08 kB / 59,74 kB transférés). La bibliothèque n’est pas incluse dans l’initial.
- Le build conserve un avertissement du budget CSS de page : `12,98 kB` pour `10,00 kB`; budget inchangé et sous le seuil d’erreur de `16 kB`. Angular signale aussi l’usage CommonJS de `saxes` dans le chemin de lecture XLSX.
- Les tests jsdom continuent d’émettre l’avertissement attendu sur `HTMLCanvasElement.getContext()`; aucun test n’échoue.

### Audit npm et état Git

Après installation, `npm audit` en ligne retourne toujours deux vulnérabilités déjà présentes dans le lockfile : `css-what@8.0.0` modérée et `domutils@4.0.2` élevée. Aucun avis ne concerne `@office-kit/xlsx` ni `fflate@0.8.4`. Aucun `npm audit fix`, mise à jour ni changement de version transitive préexistante n’a été appliqué.

Le dépôt reste sur `feature/ms-training`, HEAD `6c202628c13e`; les modifications locales préexistantes restent présentes et aucune n’a été indexée. Le rapport est actualisé, sans commit, push ni merge. Au contrôle de fin, les seuils de ressources sont respectés : `15,2 Gio` libres sur C: et environ `58 %` de mémoire engagée.
