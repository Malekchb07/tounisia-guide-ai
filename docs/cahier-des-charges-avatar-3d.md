# Cahier des charges — Modèles 3D de Yasmine et Youssef

**Projet :** TourGuide AI, visite en réalité augmentée des monuments de Djerba et Medenine
**Livrables :** deux personnages 3D animés, `yasmine.glb` et `youssef.glb`
**Destinataire :** un outil d'IA de génération 3D (et la personne qui le pilote)

---

## 1. À quoi servent ces modèles

Dans l'application (page « Visite AR »), la caméra du téléphone est ouverte en plein écran et le guide 3D est affiché par‑dessus, en temps réel, dans le navigateur (moteur Three.js) :

- quand le visiteur **marche**, le guide se retourne, lui **montre son dos** et **marche devant lui** ;
- quand le visiteur **s'arrête**, le guide **se retourne**, revient vers lui et **lui parle face à face** de l'histoire du lieu ;
- pendant qu'il parle, ses **lèvres bougent** avec la voix, il **cligne des yeux** et fait des **gestes**.

Le personnage doit donc être réussi **de face, de dos et de profil**, et rester léger pour un téléphone.

L'application fonctionne déjà avec un personnage provisoire. Dès que les fichiers ci‑dessous sont déposés dans `public/models/`, ils le remplacent automatiquement, sans autre changement de code.

---

## 2. Description des personnages

Les deux illustrations de référence (vue de face, en pied) sont la base visuelle. Style recherché : **illustration chaleureuse, semi‑réaliste « cartoon »** (proche d'un film d'animation), pas photoréaliste.

### Yasmine (guide femme)

| Élément | Description |
|---|---|
| Âge, allure | Jeune femme d'environ 25–30 ans, souriante, accueillante |
| Peau | Teint mat, brun chaud |
| Cheveux | Bruns foncés, ondulés, au niveau des épaules |
| Chapeau | Grand chapeau de paille à large bord, **bande tissée bleue** à motifs géométriques blancs |
| Haut | Tunique blanche à col fendu, broderies blanches discrètes |
| Manteau | Long manteau ouvert (kaftan) **bleu**, larges manches évasées, **bordures blanches brodées** (motifs berbères, petites fleurs) |
| Ceinture | Ceinture tissée **multicolore** (rouge, orange, vert, bleu), nouée sur le côté, avec franges |
| Pantalon | Sarouel **bleu marine** ample, resserré aux chevilles |
| Chaussures | Bottines en cuir **marron** |
| Bijoux | Collier en argent avec pendentif **khomsa** (main de Fatma), boucles d'oreilles pendantes en argent |

### Youssef (guide homme)

| Élément | Description |
|---|---|
| Âge, allure | Jeune homme d'environ 25–30 ans, souriant, chaleureux |
| Peau | Teint mat, brun clair |
| Cheveux | Bruns foncés, courts et ondulés, qui dépassent sous la chéchia |
| Barbe | Barbe courte bien taillée, moustache |
| Couvre‑chef | **Chéchia rouge** tunisienne (bonnet en feutre, forme cylindrique) |
| Haut | T‑shirt **rayé blanc et bleu marine** (rayures horizontales) |
| Veste | Veste courte ouverte **bleu marine**, bordures brodées claires (motif en zigzag) |
| Châle | Grand foulard/châle **blanc à rayures rouges et bleues** posé sur les épaules, avec **franges et pompons** |
| Pantalon | Sarouel **bleu marine** ample |
| Chaussures | Espadrilles tissées **gris clair** |

**Respect culturel :** les tenues s'inspirent des tenues traditionnelles tunisiennes. Éviter tout mélange avec d'autres cultures (pas de keffieh noir et blanc, pas de fez turc à long gland, pas de babouches marocaines pointues).

---

## 3. Exigences techniques

| Point | Exigence |
|---|---|
| Format | **glTF 2.0 binaire (`.glb`)**, un fichier par personnage, textures intégrées |
| Noms de fichiers | `yasmine.glb` et `youssef.glb` |
| Unités et taille | Mètres ; Yasmine ≈ **1,65 m**, Youssef ≈ **1,78 m** |
| Orientation | Axe **Y vers le haut**, personnage **tourné vers +Z** (face à la caméra) |
| Origine | Au sol, **entre les deux pieds** |
| Pose de repos | Pose en **A** ou en **T**, bouche fermée, expression neutre souriante |
| Polygones | **≤ 30 000 triangles** (maximum absolu 50 000) |
| Textures | Matériaux PBR (couleur, normales, rugosité/métal), **1024 × 1024** (2048 maximum), pas de transparence sauf si indispensable |
| Poids du fichier | **≤ 5 Mo** visés, 8 Mo maximum |
| Squelette | Humanoïde standard (le squelette **Mixamo** convient), ≤ 65 os, ≤ 4 influences par sommet |
| Vêtements | Manteau, châle, chapeau et franges **liés au squelette** (ils suivent les jambes et les bras pendant la marche, sans traverser le corps) |

---

## 4. Animations demandées

Les noms doivent **commencer par** les mots ci‑dessous (majuscules sans importance). Toutes les animations sont **en boucle** et **sur place** (*in place*, sans déplacement du personnage dans la scène : c'est l'application qui le déplace).

| Nom | Obligatoire | Description |
|---|---|---|
| `Idle` | Oui | Debout, respiration légère, petit balancement, regard vivant |
| `Walk` | Oui | Marche naturelle, tranquille (visite de musée), **sur place** |
| `Talk` | Oui | Debout en train d'expliquer : gestes des mains, hochements de tête |
| `Wave` | Optionnel | Salut de la main (accueil) |
| `Point` | Optionnel | Montre quelque chose du bras (« regardez cette porte ») |

30 images par seconde. Les demi‑tours sont gérés par l'application : il n'est pas nécessaire d'animer les virages.

---

## 5. Visage et synchronisation des lèvres

L'application fait bouger la bouche avec la voix et fait cligner les yeux. Il faut **au minimum** :

| Élément | Nom attendu | Rôle |
|---|---|---|
| Ouverture de la bouche | morph target **`jawOpen`** *ou* un os dont le nom contient **`Jaw`** | Lèvres synchronisées avec la voix |
| Clignement œil gauche | morph target **`eyeBlinkLeft`** | Clignement |
| Clignement œil droit | morph target **`eyeBlinkRight`** | Clignement |

**Recommandé (meilleure synchronisation)** : les 15 visèmes standard Oculus/ARKit, en morph targets nommés exactement :
`viseme_sil`, `viseme_PP`, `viseme_FF`, `viseme_TH`, `viseme_DD`, `viseme_kk`, `viseme_CH`, `viseme_SS`, `viseme_nn`, `viseme_RR`, `viseme_aa`, `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`, plus `mouthSmile`.

La bouche doit contenir des **dents et une langue** simples, visibles quand elle s'ouvre.

---

## 6. Démarche proposée avec des outils d'IA

Les outils cités sont des exemples à vérifier au moment du projet (fonctionnalités, prix, **licence d'utilisation commerciale**).

1. **Planche de personnage (images).** À partir de l'illustration, générer une planche **face / profil / dos** en pose A, fond blanc uni, même éclairage (outil de génération d'images acceptant une image de référence). Corriger à la main ce qui ne correspond pas à l'illustration.
2. **Image vers 3D.** Importer les vues dans un outil « image to 3D » multi‑vues (par exemple Meshy, Tripo ou Rodin). Demander une topologie propre (« quad remesh ») et une texture PBR.
3. **Squelette et animations.** Utiliser l'auto‑rigging de l'outil, ou **Mixamo** (Adobe, gratuit) : importer le modèle, placer les repères, puis ajouter *Idle*, *Walking* (cocher **In Place**), *Talking*, et en option *Waving* et *Pointing*.
4. **Visage.** Les outils d'IA ne créent en général pas les morph targets du visage. Dans **Blender** (gratuit), ajouter au minimum `jawOpen`, `eyeBlinkLeft` et `eyeBlinkRight`, ou faire appel à un artiste 3D pour cette étape (quelques heures de travail).
5. **Export.** Dans Blender, renommer les animations (`Idle`, `Walk`, `Talk`…), vérifier l'échelle, l'orientation et l'origine, puis exporter en **glTF binaire (.glb)** avec les animations et les morph targets.
6. **Optimisation.** Réduire si besoin le nombre de polygones et la taille des textures pour respecter la section 3.

### Textes à donner aux outils (en anglais, ils les comprennent mieux)

**Yasmine — planche de personnage :**
> Full-body character turnaround sheet, front view, side view and back view, A-pose, plain white background, consistent lighting, stylized semi-realistic animated-film style. A friendly Tunisian woman in her late twenties, warm tan skin, shoulder-length wavy dark brown hair, wide-brim woven straw hat with a blue geometric woven band, white embroidered tunic, long open royal-blue kaftan coat with wide flared sleeves and white embroidered Berber borders, multicolour woven sash belt with fringes, loose navy-blue harem trousers gathered at the ankles, brown leather ankle boots, silver khomsa (hand of Fatima) pendant necklace, silver drop earrings. Neutral friendly expression, mouth closed.

**Youssef — planche de personnage :**
> Full-body character turnaround sheet, front view, side view and back view, A-pose, plain white background, consistent lighting, stylized semi-realistic animated-film style. A friendly Tunisian man in his late twenties, light tan skin, short wavy dark brown hair, short neat beard and moustache, red Tunisian chechia felt cap, white and navy horizontally striped t-shirt, short open navy-blue jacket with light zigzag embroidered trim, large white shawl with red and blue stripes and tasselled fringes draped over the shoulders, loose navy-blue harem trousers, light grey woven espadrilles. Neutral friendly expression, mouth closed.

**Image vers 3D (pour les deux) :**
> Game-ready stylized character, clean quad topology, about 30k triangles, PBR textures 1024 px, A-pose, separate eyes, teeth and tongue, clothing as part of a single skinned mesh.

---

## 7. Livraison et vérification

1. Déposer `yasmine.glb` et `youssef.glb` dans le dossier **`public/models/`** du projet.
2. Vérifier chaque fichier :
   - il s'ouvre sans erreur dans un visualiseur glTF en ligne (par exemple *glTF Viewer* de Don McCurdy) et passe le *glTF Validator* sans erreur ;
   - les animations `Idle`, `Walk` et `Talk` apparaissent et tournent en boucle sur place ;
   - `jawOpen` (ou l'os `Jaw`) ouvre la bouche, et `eyeBlinkLeft` / `eyeBlinkRight` ferment les yeux.
3. Ouvrir la page **Visite AR** sur un téléphone Android et sur un iPhone, puis vérifier :
   - le guide apparaît à la place du personnage provisoire, à la bonne taille, les pieds au sol ;
   - il marche de dos quand on appuie sur « Je marche », se retourne et parle quand on s'arrête ;
   - les lèvres bougent avec la voix et l'animation reste fluide (au moins 30 images par seconde).

### Critères d'acceptation

- [ ] Ressemblance fidèle aux deux illustrations, de face **et** de dos
- [ ] Tenues tunisiennes respectées (section 2)
- [ ] Format, taille, orientation, origine et poids conformes (section 3)
- [ ] Animations `Idle`, `Walk` et `Talk` présentes, en boucle, sur place
- [ ] Bouche et clignement des yeux fonctionnels (section 5)
- [ ] Vêtements sans déformation gênante pendant la marche
- [ ] Fluide sur un téléphone de milieu de gamme
- [ ] Droits d'utilisation commerciale confirmés pour chaque outil utilisé
