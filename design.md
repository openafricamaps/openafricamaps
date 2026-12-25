# Direction de design

**Idée.** Le logo est un point rouge dans le contour d'un quartier. La page raconte ce point : il est visible sur le continent, puis sur le pays, la ville et la rue. À la fin, le contour du quartier se dessine autour de lui.

**Position.** « La plateforme de cartes de l'Afrique » : on montre toute la puissance, pas une seule fonction. Bamako est un exemple, jamais le sujet.

**Récit.** Le continent, le Mali, la ville, la rue, le trajet. Ensuite : douze fonctions dessinées sur la même carte, les quatre familles d’API, les écrans, les métiers, ce qui est pensé pour ici, les langues, l'indépendance, l'installation, l'état réel, les avis.

**Couleurs.** Charte OpenAfricaMaps : ivoire `#FBF5F4`, encre `#241C19`, nuit `#16110F`. La latérite `#C4502A` sert seulement au point, au trajet, aux liens et aux boutons, et au contour du champ où l'on écrit. Sur la carte, les repères ont sept couleurs (`src/carte/lib/marks.ts`), toutes lisibles avec une icône blanche.

**Polices.** Readex Pro 600 pour les titres, Fira Sans pour le texte, Fira Code pour les commandes.

**Mouvement.** Sobre : pas de rebond. Le grand moment est le zoom du haut de page. Il suit le défilement, sans jamais le bloquer. Avec « réduire les animations », chaque étape s'affiche d'un coup.

**Vérité.** Chaque chiffre vient du service ou des données (voir `src/accueil/facts.ts`). Aucun faux client, aucun faux avis.

**Documentation.** Même charte, en clair, dans `/docs` (`src/docs`). Les réponses affichées viennent du service : `node scripts/docs.mjs`.

**Interdits.** Dégradés néon, lueurs, émojis, cartes empilées sans raison, sous-titres qui répètent le titre.

**Inspiration.** Sites notés dans Obsidian : Annnimate et React Bits (textes et cartes qui s'empilent au défilement), Designeer. Aucun code copié.
