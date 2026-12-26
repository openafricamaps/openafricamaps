# Direction de design

**Idée.** Le logo est un point rouge dans le contour d'un quartier. La page raconte ce point : il est visible sur le continent, puis sur le pays, la ville et la rue. À la fin, le contour du quartier se dessine autour de lui.

**Position.** « La plateforme de cartes de l'Afrique » : on montre toute la puissance, pas une seule fonction. Bamako est un exemple, jamais le sujet.

**Récit.** Le continent, le Mali, la ville, la rue, le trajet. Ensuite : douze fonctions dessinées sur la même carte, les quatre familles d’API, les écrans, les métiers, ce qui est pensé pour ici, les langues, l'indépendance, l'installation, l'état réel, les avis.

**Couleurs.** Charte OpenAfricaMaps : ivoire `#FBF5F4`, encre `#241C19`, nuit `#16110F`. La latérite `#C4502A` sert seulement au point, au trajet, aux liens et aux boutons, et au contour du champ où l'on écrit. Sur la carte, les repères ont sept couleurs (`src/carte/lib/marks.ts`), toutes lisibles avec une icône blanche.

**Polices.** Readex Pro 600 pour les titres, Fira Sans pour le texte, Fira Code pour les commandes. Tailles retenues : texte de 15 px et titre de page de 28 px dans la documentation.

**Langues.** Anglais par défaut, français sous `/fr`. Les deux disent la même chose, chacune avec ses nombres et ses espaces.

**Mouvement.** Sobre : pas de rebond. Le grand moment est le zoom du haut de page. Il suit le défilement, sans jamais le bloquer. Avec « réduire les animations », chaque étape s'affiche d'un coup. En bas de page, le nom est posé en relief sur les rues de Bamako : un vrai trajet à moto passe devant et soulève les lettres. Un bouton l'arrête.

**Composants.** Menus, onglets, fenêtre de recherche et barre latérale viennent de Keyframery, style `data-motion="subtle"`. On ne change pas leurs durées une à une : seulement `--kf-speed` ou le style.

**Vérité.** Chaque chiffre vient du service ou des données (voir `src/accueil/facts.ts`). Aucun faux client, aucun faux avis.

**Documentation.** Même charte, dans `/docs` (`src/docs`). Deux thèmes : clair sur page blanche, sombre sur la nuit `#16110F` avec une latérite plus claire (`#E07B58`, liens `#EB9A7B`) pour rester lisible ; par défaut, celui de l'appareil. Une couleur s'écrit avec une variable de `docs.css`, jamais en dur, et reste lisible dans les deux (4,5 au moins). Barre latérale que l'on ferme et rouvre, recherche de tout le site avec Ctrl+K, boutons qui copient une consigne pour chaque agent. Les réponses affichées viennent du service : `node scripts/docs.mjs`.

**Interdits.** Dégradés néon, lueurs, émojis, cartes empilées sans raison, sous-titres qui répètent le titre.

**Inspiration.** Sites notés dans Obsidian : Annnimate et React Bits (textes et cartes qui s'empilent au défilement), Designeer. Aucun code copié.
