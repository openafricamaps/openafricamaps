import { type Lang, LOCALES } from '../langue';
import { FACTS } from './facts';
import answers from './puissance.json';

/*
 * The words of the home page, in each language. Only the server reads this
 * file: the sections receive plain texts, with the numbers already written.
 */

const words = (lang: Lang) => {
  const number = (value: number, digits = 0) => value.toLocaleString(LOCALES[lang], { maximumFractionDigits: digits });
  const { around, address, along, zone, ride, car, steps, riders, tour, team, fence, trace } = answers;
  const km = (metres: number) => `${number(metres / 1000, 1)} km`;
  const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;
  return {
    places: number(FACTS.places), localities: number(FACTS.localities), motorcycle: `${number(FACTS.motorcycleKm, 1)} km`, car: `${number(FACTS.carKm, 1)} km`,
    around: around.count, ride: km(ride.metres), drive: km(car.metres), turn: steps.at(-2)!.text[lang], quickest: minutes(riders.find((rider) => rider.best)!.seconds),
    written: km(tour.writtenMetres), best: km(tour.metres), team: team.map(({ seconds }) => minutes(seconds)),
    inside: fence.clients.filter(({ inside }) => inside).length, clients: fence.clients.length, along: along.count,
    trace: trace.points.length, matched: km(trace.metres), zone: number(zone.total), address: address.text[lang],
  };
};

const EN = () => {
  const n = words('en');
  const pack = `under ${FACTS.offlinePack} MB`;
  return {
    title: 'OpenAfricaMaps | The map platform for Africa',
    description: 'Search, find your way, guide, plan a round: everything you need to build your applications, on your own server.',
    header: {
      skip: 'Skip the animation', brand: 'OpenAfricaMaps, top of the page', menu: 'Menu', open: 'Open the menu', language: 'Language', try: 'Try the map', code: 'Code on GitHub',
      links: [['#power', 'Features'], ['#families', 'APIs'], ['#jobs', 'Use cases'], ['#status', 'Status'], ['/docs', 'Docs']],
    },
    stage: {
      label: 'From the continent to the street',
      title: 'The map platform for Africa.',
      note: 'No account, right in your browser.', agent: 'Build with your agent',
      captions: [
        { title: [`Built for ${FACTS.countries} countries.`, 'Mali is ready.'], text: `${n.places} places and ${n.localities} cities, villages and neighborhoods are already in. The other countries install the same way: Senegal has been tried, the others still have to be.` },
        { title: ['It knows the city, street by street.'], text: 'Find a place, count a neighborhood, see what you can reach in ten minutes: it all starts from OpenStreetMap, the map anyone can complete.' },
        { title: ['It goes down to the street.'], text: 'A place name, an address, a GPS point, a short code or a landmark: people say where they are in their own way.' },
        { title: ['And it takes you there.'], trips: [`${n.motorcycle} by motorcycle`, `${n.car} by car`], text: 'The route, the arrival time, the voice that guides you, and the best order when there are several stops.' },
      ],
      hint: 'Scroll down to the street',
      source: '© OpenStreetMap contributors',
    },
    power: {
      title: 'Twelve questions, one platform.',
      text: 'Each drawing is a real answer from the service. The example is in Bamako; the requests are the same for any country you install.',
      questions: [
        ['Find what is around', `${n.around} restaurants, cafés and bars less than 2 km from the center.`],
        ['Draw a route', `${n.ride} by motorcycle, ${n.drive} by car, for the same arrival.`],
        ['Guide by voice', `“${n.turn}.”`],
        ['Send the closest one', `Five motorcycles, one customer. The quickest arrives in ${n.quickest}.`],
        ['Put a round in order', `${n.written} in the order written down, ${n.best} in the best order.`],
        ['Share between two riders', `Ten customers, two riders: ${n.team[0]} and ${n.team[1]} on the road, return included.`],
        ['See how far you can go', 'Everything you can reach by motorcycle in 3, 5 and 7 minutes from the center.'],
        ['Know who is in the zone', `${n.inside} customers out of ${n.clients} in the delivery zone. A circle, a neighborhood or your own drawing.`],
        ['Search along the way', `${n.along} shops less than 200 m from the route.`],
        ['Clean a GPS trace', `${n.trace} shaky example points become a ${n.matched} route.`],
        ['Count a neighborhood', `${n.zone} places in this 1.5 km circle, counted by type.`],
        ['Explain a location', `“${n.address}”`],
      ],
      alsoTitle: 'And more, in the same installation',
      also: [
        'Complete an address while typing', 'Tell the arrival time', 'Avoid tolls and tracks', 'Locate a hundred addresses at once',
        'Regions, districts, communes and neighborhoods', 'Short addresses with Plus Codes', 'A map picture for a receipt or a message', 'The time it is where your customer is',
        `Map and search of a city without a connection, ${pack}`, 'Your own places on the map', 'Longer times at rush hour', 'Access keys and request tracking',
      ],
    },
    families: { title: 'Four families, one address.' },
    screens: {
      title: 'See it at work, right now.', try: 'Try it',
      list: [
        { title: 'Search', text: 'A place, a neighborhood, a landmark, even misspelled. The card says where it is in simple words.', alt: 'Card of a pharmacy in Hamdallaye, with its address written from a landmark' },
        { title: 'Go there', text: 'By motorcycle or by car, with voice guidance and a new route when you take a wrong turn.', alt: 'Motorcycle route in Bamako, with two options' },
        { title: 'Deliver', text: 'Give your stops, or a file. The service finds the best order and the total time.', alt: 'Round of four stops in Bamako, in the best order' },
        { title: 'Know how far', text: 'See what you can reach in 5, 10 or 15 minutes, and the places found there.', alt: 'Areas reached in 5, 10 and 15 minutes by motorcycle from the center of Bamako' },
        { title: 'Leave without a network', text: 'Download the city once. The map and the search then work without a connection.', alt: 'Search for pharmacies in Bamako without a connection' },
      ],
    },
    jobs: {
      title: 'Build anything that has to find, go or arrive.',
      list: [
        ['Deliver', 'Delivery', 'Find the customer the first time, put the stops in order, tell the arrival time.'],
        ['Transport', 'Transport and motorcycle taxis', 'Send the closest motorcycle or car, and show the route before leaving.'],
        ['Care', 'Health and emergency services', 'Choose the ambulance that arrives first, and the health center reached fastest.'],
        ['Repair', 'Telecoms, water and energy', 'Plan the day of the technicians and find every installation again.'],
        ['Finance', 'Banking and payments', 'Place a branch or a service point where customers can really go.'],
        ['Govern', 'City halls and public services', 'See which neighborhoods are far from a school or a health center.'],
        ['Farm', 'Agriculture', 'Locate the villages and prepare the collection of the harvest.'],
        ['Welcome', 'Tourism', 'Give visitors a city map that works without a connection.'],
      ],
    },
    here: {
      title: 'Made for here, from the first line.',
      habits: [
        { title: 'A motorcycle is not a car.', problem: `From Bolibana to Bougouba, it rides ${n.motorcycle}. A car drives ${n.car}.`, answer: 'Motorcycles have their own routes and their own times. You can add the tricycle, the truck, the bicycle and walking.' },
        { title: 'The network drops at the wrong moment.', problem: 'A map that needs the internet stops with it, often far from the office.', answer: `The map and the search of a city like Bamako take ${pack}, kept in the phone.` },
        { title: '“It’s behind the market.”', problem: 'People explain a location with a landmark. A usual map asks for a number and a street.', answer: 'The address gives the closest landmark, the distance and the direction. The guidance speaks with landmarks too.' },
        { title: 'Everyone writes an address their own way.', problem: '“Rue 14, Badalabugu, Bamako”: one mistake, and the rider leaves for the wrong place.', answer: 'The service checks each part, corrects “Badalabougou”, finds the street and suggests the clean address. You have it confirmed.' },
      ],
    },
    languages: { title: 'It guides in five languages.', label: 'Language of the guidance', text: 'A real instruction, at the same point of the same trip. Addresses and the map change language too.' },
    vision: {
      title: 'A map of Africa must speak like its people, work when the network is down, and belong to those who use it.',
      principles: [
        ['On your side', 'The map, the search and the routes run on your server. The positions of your customers never leave it.'],
        ['No bill per search', 'You pay for your server, not for each request. If a provider changes its prices or stops, you carry on.'],
        ['Together', 'The data comes from OpenStreetMap, the map everyone can correct. A street added by one resident helps everybody.'],
      ],
    },
    install: {
      title: 'One command, and your application has its map.',
      texts: [
        'The script downloads the data of the country, prepares the map, the search and the routes, then checks that everything answers. Plan for 8 GB of memory.',
        'Your applications then ask a single address. Six SDKs cover the whole API: JavaScript, React Native, Flutter, Kotlin, Swift and Laravel. An application written for Google Maps or Mapbox keeps almost all its code.',
      ],
      docs: 'Read the documentation', agents: 'Or hand it to your agent',
      agentsText: 'Copy the prompt and paste it. It says where the documentation is and what is easy to get wrong.',
      example: 'Example: install, then put a round in order', note: 'A round of four stops. A real answer, shortened.',
    },
    state: {
      title: 'Where we are, plainly.', works: 'It works', missing: 'Not yet',
      working: [
        'Mali, tried from start to finish', 'Senegal, installed and tried in Dakar: search, map and routes', `The ${FACTS.countries} countries, imported together: search and addresses tried in each capital`,
        'One boundary file per country, from open sources, that you can replace by yours',
        'Search and addresses, in five languages', 'Motorcycle and car routes, with guidance', 'Rounds, zones and GPS traces', 'Search in Bamako without a connection, and its map in the browser',
        'Six SDKs with the whole API: JavaScript, React Native, Flutter, Kotlin, Swift and Laravel', 'The SDKs for JavaScript and React Native on npm, the one for Flutter on pub.dev, the one for Kotlin on Maven Central, the one for Laravel on Packagist and the one for Swift in Swift Package Manager, as a trial version',
        'The code on GitHub, under the Apache 2.0 license, with ready-made Docker images', 'Five sample applications, with their code',
      ],
      waiting: [
        'A service online, to try the map of this site: for now, install your own',
        'Routes and the map: tried in ten countries, not in the others yet', 'Live traffic: only average rush hours are taken into account', 'Routes without a connection',
        'On a real phone: the maps of the SDKs for Kotlin and Swift, the one for React Native on an iPhone, and the downloaded map',
        'The final version 1.0.0: the one published, 1.0.0-rc.3, is a trial', 'Official neighborhood boundaries: many are estimated', 'Complete boundaries everywhere: Chad has no departments, Egypt and Cabo Verde have one level', 'The first users: your feedback counts double',
      ],
    },
    feedback: {
      title: 'Tell us what you are missing.', text: 'The platform is being built now. An idea, a defect, a misplaced address, a country to open: your feedback decides what comes next.',
      message: 'Your feedback', example: 'For example: in my neighborhood, there is no…', optional: '(optional)', choose: 'Choose', job: 'You mostly want to', country: 'Next country to open',
      contact: 'Email or phone', contactUse: 'Only used to answer you.', website: 'Website', send: 'Send my feedback', sending: 'Sending…',
      failed: 'It was not sent. Your text is still here: try again.', busy: 'Many messages are arriving at once. Try again in a minute.',
      thanks: 'It arrived. Thank you!', thanksText: 'If you left a contact, we will be able to answer you.', again: 'Send another one', colon: ': ',
    },
    closing: { title: 'And you, what will you build?', text: 'Open the map, search, draw, plan. Then picture the same thing in your application.' },
    footer: {
      columns: [
        { title: 'The project', links: [['#power', 'Features'], ['#families', 'APIs'], ['#jobs', 'Use cases'], ['#here', 'Made for here'], ['#vision', 'Vision'], ['#status', 'Status'], ['#feedback', 'Feedback'], ['/brand', 'Brand']] },
        { title: 'The map', links: [['/carte', 'Search'], ['/carte/trajet', 'Route'], ['/carte/tournee', 'Round'], ['/carte/zones', 'Zones'], ['/carte/hors-ligne', 'Offline']] },
        { title: 'Developers', links: [['/docs', 'Documentation'], ['/docs/get-started', 'Get started'], ['/docs/sdks', 'The six SDKs'], ['/docs/migrate', 'Move from Google Maps'], ['https://github.com/openafricamaps/openafricamaps', 'Code on GitHub'], ['https://www.npmjs.com/org/openafricamaps', 'Packages on npm'], ['https://pub.dev/packages/openafricamaps', 'Package on pub.dev'], ['https://central.sonatype.com/artifact/io.github.openafricamaps/openafricamaps-android', 'Package on Maven Central'], ['https://packagist.org/packages/openafricamaps/laravel', 'Package on Packagist'], ['https://github.com/openafricamaps/openafricamaps-swift', 'Swift package']] },
        { title: 'Sources', links: [['https://www.openstreetmap.org/copyright', 'OpenStreetMap'], ['https://data.humdata.org/dashboards/cod', 'OCHA, administrative boundaries'], ['https://data.apps.fao.org/catalog/dataset/b0634117-37c0-4125-ad87-89cb9aec4eea', 'FAO, boundaries of the Congo'], ['https://datacatalog.worldbank.org/search/dataset/0038272/world-bank-official-boundaries', 'World Bank, boundaries of Togo'], ['https://www.naturalearthdata.com/', 'Natural Earth, country outlines']] },
      ],
      scene: 'The name OpenAfricaMaps standing over the streets of Bamako, and a trip that passes in front of it',
      pause: 'Pause the animation', play: 'Play the animation',
      legal: 'Data © OpenStreetMap contributors, under the ODbL license. Country outlines are simplified and express no position on borders.',
    },
  };
};

export type HomeTexts = ReturnType<typeof EN>;

const FR = (): HomeTexts => {
  const n = words('fr');
  const pack = `moins de ${FACTS.offlinePack} Mo`;
  return {
    title: 'OpenAfricaMaps | La plateforme de cartes de l’Afrique',
    description: 'Chercher, se repérer, guider, organiser une tournée : tout ce qu’il faut pour construire vos applications, sur votre propre serveur.',
    header: {
      skip: 'Passer l’animation', brand: 'OpenAfricaMaps, haut de la page', menu: 'Menu', open: 'Ouvrir le menu', language: 'Langue', try: 'Essayer la carte', code: 'Code sur GitHub',
      links: [['#power', 'Fonctions'], ['#families', 'Les API'], ['#jobs', 'Métiers'], ['#status', 'Où on en est'], ['/docs', 'Docs']],
    },
    stage: {
      label: 'Du continent à la rue',
      title: 'La plateforme de cartes de l’Afrique.',
      note: 'Sans compte, dans le navigateur.', agent: 'Avec votre agent',
      captions: [
        { title: [`Prévue pour ${FACTS.countries} pays.`, 'Le Mali est prêt.'], text: `${n.places} lieux et ${n.localities} villes, villages et quartiers y sont déjà rangés. Les autres pays s’installent de la même façon : le Sénégal a été essayé, les autres restent à essayer.` },
        { title: ['Elle connaît la ville, rue par rue.'], text: 'Chercher un lieu, compter un quartier, voir ce qu’on atteint en dix minutes : tout part d’OpenStreetMap, la carte que chacun peut compléter.' },
        { title: ['Elle descend jusqu’à la rue.'], text: 'Un nom de lieu, une adresse, un point GPS, un code court ou un repère : chacun dit où il est, à sa façon.' },
        { title: ['Et elle vous y emmène.'], trips: [`${n.motorcycle} à moto`, `${n.car} en voiture`], text: 'Le trajet, l’heure d’arrivée, la voix qui guide, et le meilleur ordre quand il y a plusieurs arrêts.' },
      ],
      hint: 'Défilez : on descend jusqu’à la rue',
      source: '© les contributeurs d’OpenStreetMap',
    },
    power: {
      title: 'Douze questions, une seule plateforme.',
      text: 'Chaque dessin est une vraie réponse du service. L’exemple est à Bamako ; les demandes sont les mêmes pour tout pays installé.',
      questions: [
        ['Trouver autour de soi', `${n.around} restaurants, cafés et bars à moins de 2 km du centre.`],
        ['Tracer un trajet', `${n.ride} à moto, ${n.drive} en voiture, pour la même arrivée.`],
        ['Guider à la voix', `« ${n.turn}. »`],
        ['Envoyer le plus proche', `Cinq motos, un client. La plus rapide arrive en ${n.quickest}.`],
        ['Ordonner une tournée', `${n.written} dans l’ordre écrit, ${n.best} dans le meilleur ordre.`],
        ['Partager entre deux motos', `Dix clients, deux livreurs : ${n.team[0]} et ${n.team[1]} de route chacun, retour compris.`],
        ['Voir jusqu’où on va', 'Tout ce qu’on atteint à moto en 3, 5 et 7 minutes depuis le centre.'],
        ['Savoir qui est dans la zone', `${n.inside} clients sur ${n.clients} dans la zone de livraison. Un cercle, un quartier ou votre propre dessin.`],
        ['Chercher sur la route', `${n.along} commerces à moins de 200 m du trajet.`],
        ['Nettoyer une trace GPS', `${n.trace} points d’exemple qui tremblent deviennent un trajet de ${n.matched}.`],
        ['Compter un quartier', `${n.zone} lieux dans ce cercle de 1,5 km, comptés par type.`],
        ['Expliquer un endroit', `« ${n.address} »`],
      ],
      alsoTitle: 'Et encore, dans la même installation',
      also: [
        'Compléter une adresse pendant la frappe', 'Annoncer l’heure d’arrivée', 'Éviter les péages et les pistes', 'Situer cent adresses d’un coup',
        'Régions, cercles, communes et quartiers', 'Codes courts Plus Codes', 'Image de carte pour un reçu ou un message', 'L’heure qu’il est chez votre client',
        `Carte et recherche d’une ville sans connexion, ${pack}`, 'Vos propres lieux sur la carte', 'Durées allongées aux heures de pointe', 'Clés d’accès et suivi des demandes',
      ],
    },
    families: { title: 'Quatre familles, une seule adresse.' },
    screens: {
      title: 'Voyez-la à l’œuvre, tout de suite.', try: 'Essayer',
      list: [
        { title: 'Chercher', text: 'Un lieu, un quartier, un repère, même mal écrit. La fiche dit où c’est avec des mots simples.', alt: 'Fiche d’une pharmacie de Hamdallaye, avec son adresse écrite par repère' },
        { title: 'Y aller', text: 'À moto ou en voiture, avec le guidage à la voix et un nouveau calcul si on se trompe de route.', alt: 'Trajet à moto dans Bamako, avec deux options' },
        { title: 'Livrer', text: 'Donnez vos arrêts, ou un fichier. Le service trouve le meilleur ordre et la durée totale.', alt: 'Tournée de quatre arrêts dans Bamako, dans le meilleur ordre' },
        { title: 'Savoir jusqu’où', text: 'Voyez ce qu’on atteint en 5, 10 ou 15 minutes, et les lieux qui s’y trouvent.', alt: 'Zones atteintes en 5, 10 et 15 minutes à moto depuis le centre de Bamako' },
        { title: 'Partir sans réseau', text: 'Téléchargez la ville une fois. La carte et la recherche marchent ensuite sans connexion.', alt: 'Recherche de pharmacies dans Bamako sans connexion' },
      ],
    },
    jobs: {
      title: 'Construisez dessus tout ce qui doit trouver, aller ou arriver.',
      list: [
        ['Livrer', 'Livraison', 'Trouver le client du premier coup, ranger les arrêts, annoncer l’heure d’arrivée.'],
        ['Transporter', 'Transport et moto-taxi', 'Envoyer la moto ou la voiture la plus proche, et montrer le trajet avant de partir.'],
        ['Soigner', 'Santé et secours', 'Choisir l’ambulance qui arrive en premier, et le centre de santé le plus vite atteint.'],
        ['Dépanner', 'Télécoms, eau et énergie', 'Organiser la journée des techniciens et retrouver chaque installation.'],
        ['Financer', 'Banque et paiement', 'Placer une agence ou un point de service là où les clients peuvent vraiment aller.'],
        ['Administrer', 'Mairies et services publics', 'Voir quels quartiers sont loin d’une école ou d’un centre de santé.'],
        ['Cultiver', 'Agriculture', 'Situer les villages et préparer la collecte des récoltes.'],
        ['Accueillir', 'Tourisme', 'Donner aux visiteurs une carte de la ville qui marche sans connexion.'],
      ],
    },
    here: {
      title: 'Pensée pour ici, dès la première ligne.',
      habits: [
        { title: 'Une moto n’est pas une voiture.', problem: `De Bolibana à Bougouba, elle roule ${n.motorcycle}. La voiture en fait ${n.car}.`, answer: 'La moto a ses propres trajets et ses propres durées. On peut ajouter le tricycle, le camion, le vélo et la marche.' },
        { title: 'Le réseau coupe au mauvais moment.', problem: 'Une carte qui a besoin d’internet s’arrête avec lui, souvent loin du bureau.', answer: `La carte et la recherche d’une ville comme Bamako tiennent dans ${pack}, gardés dans le téléphone.` },
        { title: '« C’est derrière le marché. »', problem: 'On explique un endroit avec un repère. Une carte classique, elle, demande un numéro et une rue.', answer: 'L’adresse donne le repère le plus proche, la distance et la direction. Le guidage aussi parle avec les repères.' },
        { title: 'Chacun écrit l’adresse à sa façon.', problem: '« Rue 14, Badalabugu, Bamako » : une faute, et le livreur part au mauvais endroit.', answer: 'Le service vérifie chaque morceau, corrige « Badalabougou », trouve la rue et propose l’adresse propre. À vous de la faire confirmer.' },
      ],
    },
    languages: { title: 'Elle guide en cinq langues.', label: 'Langue du guidage', text: 'Une vraie consigne, au même endroit du même trajet. Les adresses et la carte changent de langue aussi.' },
    vision: {
      title: 'Une carte de l’Afrique doit parler comme ses habitants, marcher quand le réseau tombe, et appartenir à ceux qui s’en servent.',
      principles: [
        ['Chez vous', 'La carte, la recherche et les trajets tournent sur votre serveur. Les positions de vos clients n’en sortent pas.'],
        ['Sans facture par recherche', 'Vous payez votre serveur, pas chaque demande. Si un fournisseur change ses prix ou s’arrête, vous continuez.'],
        ['Ensemble', 'Les données viennent d’OpenStreetMap, la carte que tout le monde peut corriger. Une rue ajoutée par un habitant profite à tous.'],
      ],
    },
    install: {
      title: 'Une commande, et votre application a sa carte.',
      texts: [
        'Le script télécharge les données du pays, prépare la carte, la recherche et les trajets, puis vérifie que tout répond. Prévoyez 8 Go de mémoire.',
        'Vos applications interrogent ensuite une seule adresse. Six SDK couvrent toute l’API : JavaScript, React Native, Flutter, Kotlin, Swift et Laravel. Une application écrite pour Google Maps ou Mapbox garde presque tout son code.',
      ],
      docs: 'Lire la documentation', agents: 'Ou confiez-la à votre agent',
      agentsText: 'Copiez la consigne et collez-la. Elle dit où est la documentation et où l’on se trompe facilement.',
      example: 'Exemple : installer, puis ordonner une tournée', note: 'Une tournée de quatre arrêts. Réponse réelle, raccourcie.',
    },
    state: {
      title: 'Où on en est, sans embellir.', works: 'Ça marche', missing: 'Pas encore',
      working: [
        'Le Mali, essayé du début à la fin', 'Le Sénégal, installé et essayé à Dakar : recherche, carte et trajets', `Les ${FACTS.countries} pays, importés ensemble : recherche et adresses essayées dans chaque capitale`,
        'Un fichier de limites par pays, de sources libres, que vous pouvez remplacer par le vôtre',
        'La recherche et les adresses, en cinq langues', 'Les trajets à moto et en voiture, avec guidage', 'Les tournées, les zones et les traces GPS', 'La recherche dans Bamako sans connexion, et sa carte dans le navigateur',
        'Six SDK avec toute l’API : JavaScript, React Native, Flutter, Kotlin, Swift et Laravel', 'Les SDK pour JavaScript et React Native sur npm, celui pour Flutter sur pub.dev, celui pour Kotlin sur Maven Central, celui pour Laravel sur Packagist et celui pour Swift dans Swift Package Manager, en version d’essai',
        'Le code sur GitHub, sous licence Apache 2.0, avec des images Docker prêtes à lancer', 'Cinq applications d’exemple, avec leur code',
      ],
      waiting: [
        'Un service en ligne, pour essayer la carte de ce site : pour l’instant, installez le vôtre',
        'Les trajets et la carte : essayés dans dix pays, pas encore dans les autres', 'Le trafic en direct : seules des heures de pointe moyennes sont prises en compte', 'Les trajets sans connexion',
        'Sur un vrai téléphone : les cartes des SDK pour Kotlin et Swift, celle pour React Native sur un iPhone, et la carte téléchargée',
        'La version 1.0.0 définitive : celle qui est publiée, la 1.0.0-rc.3, est un essai', 'Des limites de quartiers officielles : beaucoup sont estimées', 'Des limites complètes partout : le Tchad n’a pas ses départements, l’Égypte et le Cap-Vert ont un seul niveau', 'Les premiers utilisateurs : votre avis compte double',
      ],
    },
    feedback: {
      title: 'Dites-nous ce qu’il vous manque.', text: 'La plateforme se construit maintenant. Une idée, un défaut, une adresse mal placée, un pays à ouvrir : votre avis décide de la suite.',
      message: 'Votre avis', example: 'Par exemple : dans mon quartier, il manque…', optional: '(facultatif)', choose: 'Choisir', job: 'Vous voulez surtout', country: 'Pays à ouvrir ensuite',
      contact: 'E-mail ou téléphone', contactUse: 'Il sert seulement à vous répondre.', website: 'Site web', send: 'Envoyer mon avis', sending: 'Envoi…',
      failed: 'L’envoi n’a pas marché. Votre texte est toujours là : réessayez.', busy: 'Beaucoup d’avis arrivent en même temps. Réessayez dans une minute.',
      thanks: 'Bien arrivé. Merci !', thanksText: 'Si vous avez laissé un contact, nous pourrons vous répondre.', again: 'Donner un autre avis', colon: ' : ',
    },
    closing: { title: 'Et vous, qu’allez-vous construire ?', text: 'Ouvrez la carte, cherchez, tracez, organisez. Puis imaginez la même chose dans votre application.' },
    footer: {
      columns: [
        { title: 'Le projet', links: [['#power', 'Fonctions'], ['#families', 'Les API'], ['#jobs', 'Métiers'], ['#here', 'Pensée pour ici'], ['#vision', 'La vision'], ['#status', 'Où on en est'], ['#feedback', 'Votre avis'], ['/brand', 'La marque']] },
        { title: 'La carte', links: [['/fr/carte', 'Chercher'], ['/fr/carte/trajet', 'Trajet'], ['/fr/carte/tournee', 'Tournée'], ['/fr/carte/zones', 'Zones'], ['/fr/carte/hors-ligne', 'Hors ligne']] },
        { title: 'Développeurs', links: [['/docs', 'Documentation'], ['/docs/demarrer', 'Démarrer'], ['/docs/sdks', 'Les six SDK'], ['/docs/migrer', 'Venir de Google Maps'], ['https://github.com/openafricamaps/openafricamaps', 'Le code sur GitHub'], ['https://www.npmjs.com/org/openafricamaps', 'Les paquets sur npm'], ['https://pub.dev/packages/openafricamaps', 'Le paquet sur pub.dev'], ['https://central.sonatype.com/artifact/io.github.openafricamaps/openafricamaps-android', 'Le paquet sur Maven Central'], ['https://packagist.org/packages/openafricamaps/laravel', 'Le paquet sur Packagist'], ['https://github.com/openafricamaps/openafricamaps-swift', 'Le paquet Swift']] },
        { title: 'Les sources', links: [['https://www.openstreetmap.org/copyright', 'OpenStreetMap'], ['https://data.humdata.org/dashboards/cod', 'OCHA, limites administratives'], ['https://data.apps.fao.org/catalog/dataset/b0634117-37c0-4125-ad87-89cb9aec4eea', 'FAO, limites du Congo'], ['https://datacatalog.worldbank.org/search/dataset/0038272/world-bank-official-boundaries', 'Banque mondiale, limites du Togo'], ['https://www.naturalearthdata.com/', 'Natural Earth, contours des pays']] },
      ],
      scene: 'Le nom OpenAfricaMaps dressé sur les rues de Bamako, et un trajet qui passe devant',
      pause: 'Arrêter l’animation', play: 'Relancer l’animation',
      legal: 'Données © les contributeurs d’OpenStreetMap, sous licence ODbL. Les contours des pays sont simplifiés et n’expriment aucune position sur les frontières.',
    },
  };
};

export const homeTexts = (lang: Lang): HomeTexts => (lang === 'fr' ? FR() : EN());

