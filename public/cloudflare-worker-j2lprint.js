/**
 * ============================================================================
 *  J2L Print — Cloudflare Worker SEO / Reverse Proxy
 * ============================================================================
 *  Rôle :
 *   - Sert le domaine canonique https://j2lprint.fr depuis l'hôte Lovable publié
 *     print-pro-link.lovable.app, sans dépendre du sous-domaine origin.j2lprint.fr.
 *   - Force HTTPS + redirige www -> apex (301).
 *   - Cache HTML / assets / sitemaps avec des TTL adaptés.
 *   - Réécrit le domaine d origine vers le domaine canonique dans le HTML.
 *   - Marque les pages SEO gérées (X-SEO-Managed) : villes, départements,
 *     régions, catégories, sous-catégories, services, thèmes et fiches produits.
 *   - Ne met jamais en cache les pages dynamiques (panier, compte, admin…).
 *   - AUCUN repli vers la page d'accueil : une URL gérée sert UNIQUEMENT son
 *     fichier prérendu /…/index.html ; si le fichier manque -> vraie 404.
 *
 *  Données SEO (synchronisées par scripts/seo/generate.ts) :
 *   - 379 villes
 *   - 96 départements (DOM, dont Guadeloupe, retirés)
 *   - 13 régions (DOM, dont Guadeloupe, retirées)
 *   - 4 services
 *   - 8 catégories / 48 sous-catégories
 *   - 12 thèmes
 *   - 947 fiches produits clientes (lookbooks/nuanciers/échantillons exclus)
 * ============================================================================
 */

/* ----------------------------------------------------------------------------
 * 1. Configuration des domaines & des durées de cache (TTL en secondes)
 * ------------------------------------------------------------------------- */
const CANONICAL_HOST  = "j2lprint.fr";
const CANONICAL_ORIGIN = "https://j2lprint.fr";
const ORIGIN_HOST = "print-pro-link.lovable.app";
const WORKER_VERSION = "j2lprint-seo/4.6.5";
// Synced from generated SEO pages; preserves existing browsing canonicals.
const CATALOG_CATEGORY_PATHS = {"/products/category/impression-papier":"/categorie/impression-papier","/products/category/cartes-visite-enveloppes":"/categorie/impression-papier/cartes-visite-enveloppes","/products/category/papeterie":"/categorie/impression-papier/papeterie","/products/category/catering-restaurants":"/categorie/impression-papier/catering-restaurants","/products/category/brochures-magazines":"/categorie/impression-papier/brochures-magazines","/products/category/flyers-depliants-affiches":"/categorie/impression-papier/flyers-depliants-affiches","/products/category/calendriers":"/categorie/impression-papier/calendriers","/products/category/courriers-creatifs":"/categorie/impression-papier/courriers-creatifs","/products/category/publicite-exterieure":"/categorie/publicite-exterieure","/products/category/stop-trottoirs-panneaux":"/categorie/publicite-exterieure/stop-trottoirs-panneaux","/products/category/panneaux-accessoires-ext":"/categorie/publicite-exterieure/panneaux-accessoires-ext","/products/category/tonnelles-mobilier-exterieur":"/categorie/publicite-exterieure/tonnelles-mobilier-exterieur","/products/category/drapeaux-beachflags-accessoires":"/categorie/publicite-exterieure/drapeaux-beachflags-accessoires","/products/category/bannieres-structures-fixation":"/categorie/publicite-exterieure/bannieres-structures-fixation","/products/category/publicite-interieure":"/categorie/publicite-interieure","/products/category/toiles-textiles-deco-interieure":"/categorie/publicite-interieure/toiles-textiles-deco-interieure","/products/category/presentoirs-materiel-plv":"/categorie/publicite-interieure/presentoirs-materiel-plv","/products/category/stands-materiel-expo":"/categorie/publicite-interieure/stands-materiel-expo","/products/category/mobilier-interieur":"/categorie/publicite-interieure/mobilier-interieur","/products/category/panneaux-accessoires-int":"/categorie/publicite-interieure/panneaux-accessoires-int","/products/category/roll-ups":"/categorie/publicite-interieure/roll-ups","/products/category/etiquettes-stickers":"/categorie/etiquettes-stickers","/products/category/accessoires-autocollants":"/categorie/etiquettes-stickers/accessoires-autocollants","/products/category/autocollants-grand-format":"/categorie/etiquettes-stickers/autocollants-grand-format","/products/category/rubans-adhesifs":"/categorie/etiquettes-stickers/rubans-adhesifs","/products/category/films-adhesifs-type":"/categorie/etiquettes-stickers/films-adhesifs-type","/products/category/autocollants-rouleaux":"/categorie/etiquettes-stickers/autocollants-rouleaux","/products/category/petits-autocollants":"/categorie/etiquettes-stickers/petits-autocollants","/products/category/emballages-sacs":"/categorie/emballages-sacs","/products/category/sacs-tote-bags":"/categorie/emballages-sacs/sacs-tote-bags","/products/category/emballages-alimentaires":"/categorie/emballages-sacs/emballages-alimentaires","/products/category/emballages-expedition":"/categorie/emballages-sacs/emballages-expedition","/products/category/emballages-cadeaux":"/categorie/emballages-sacs/emballages-cadeaux","/products/category/objets-publicitaires-cadeaux":"/categorie/objets-publicitaires-cadeaux","/products/category/gadgets":"/categorie/objets-publicitaires-cadeaux/gadgets","/products/category/bien-etre":"/categorie/objets-publicitaires-cadeaux/bien-etre","/products/category/saisonnalite":"/categorie/objets-publicitaires-cadeaux/saisonnalite","/products/category/nourriture-boissons":"/categorie/objets-publicitaires-cadeaux/nourriture-boissons","/products/category/articles-papeterie":"/categorie/objets-publicitaires-cadeaux/articles-papeterie","/products/category/verrerie-vaisselle-gourdes":"/categorie/objets-publicitaires-cadeaux/verrerie-vaisselle-gourdes","/products/category/general":"/categorie/objets-publicitaires-cadeaux/general","/products/category/textiles-accessoires":"/categorie/textiles-accessoires","/products/category/marquage-transferts-textiles":"/categorie/textiles-accessoires/marquage-transferts-textiles","/products/category/accessoires":"/categorie/textiles-accessoires/accessoires","/products/category/vetements":"/categorie/textiles-accessoires/vetements","/products/category/produits-bebes":"/categorie/textiles-accessoires/produits-bebes","/products/category/textiles-sport":"/categorie/textiles-accessoires/textiles-sport","/products/category/textiles-bain":"/categorie/textiles-accessoires/textiles-bain","/products/category/cuisine-sejour":"/categorie/textiles-accessoires/cuisine-sejour","/products/category/panneaux-baches-vinyles-toiles":"/categorie/panneaux-baches-vinyles-toiles","/products/category/toiles-textiles":"/categorie/panneaux-baches-vinyles-toiles/toiles-textiles","/products/category/films-adhesifs":"/categorie/panneaux-baches-vinyles-toiles/films-adhesifs","/products/category/lookbooks":"/categorie/panneaux-baches-vinyles-toiles/lookbooks","/products/category/panneaux-accessoires":"/categorie/panneaux-baches-vinyles-toiles/panneaux-accessoires","/products/category/baches-banderoles":"/categorie/panneaux-baches-vinyles-toiles/baches-banderoles","/products/category/kakemono":"/categorie/publicite-interieure/kakemono"};
 const PAGE_REDIRECTS = {
   "/products/menu-cover-cava-wash": "/products/menus",
   "/products/menu-cover-clipboard-leather": "/products/menus",
   "/products/menu-cover-bamboo": "/products/menus",
   "/products/coffee-pouches-filled": "/categorie/emballages-sacs/emballages-alimentaires",
   "/products/hoodie-budget-5": "/categorie/textiles-accessoires/vetements",
   "/products/shot-glasses": "/categorie/objets-publicitaires-cadeaux/verrerie-vaisselle-gourdes",
   "/products/napkin-bamboo": "/categorie/impression-papier/catering-restaurants",
   "/devis": "/#devis",
   "/contact": "/#devis",
   // Anciennes pages statiques / index disparus -> équivalent réel
   "/produits": "/catalogue",
   "/produit": "/catalogue",
   "/product": "/catalogue",
   "/categories": "/catalogue",
   "/categorie": "/catalogue",
   "/services": "/catalogue",
   "/service": "/catalogue",
   "/villes": "/imprimerie",
   "/ville": "/imprimerie",
   "/theme": "/themes",
   "/collections": "/themes",
   // Thèmes saisonniers retirés -> collection active la plus proche.
   "/themes/coupe-du-monde-2026": "/themes/events",
   "/themes/kit-du-supporter": "/themes/events",
 };
 
 // Anciens slugs de fiches produits (renommés / retirés) -> fiche réelle.
 // Ne jamais rediriger vers un produit inexistant.
 const PRODUCT_SLUG_REDIRECTS = {
   "election-posters-fr": "posters",
 };

// Pages géographiques retirées du périmètre (DOM-TOM : Guyane, Martinique,
// Mayotte, La Réunion). Toutes ces anciennes URL -> 301 /catalogue.
// Synchronisé par scripts/seo/generate.ts. Pages géo DOM (dont Guadeloupe) supprimées -> 301 /catalogue.
const REMOVED_GEO_PATHS = ["/departement/guadeloupe","/departement/guyane","/departement/la-reunion","/departement/martinique","/departement/mayotte","/imprimerie/algrange","/imprimerie/altkirch","/imprimerie/amneville","/imprimerie/antony","/imprimerie/arcachon","/imprimerie/aubusson","/imprimerie/auray","/imprimerie/autun","/imprimerie/ay-champagne","/imprimerie/baccarat","/imprimerie/bagneres-de-bigorre","/imprimerie/baie-mahault","/imprimerie/bains","/imprimerie/bandol","/imprimerie/bar-sur-aube","/imprimerie/bar-sur-seine","/imprimerie/barr","/imprimerie/basse-terre","/imprimerie/bayeux","/imprimerie/beaucourt","/imprimerie/behren-les-forbach","/imprimerie/benfeld","/imprimerie/betheny","/imprimerie/biarritz","/imprimerie/bischheim","/imprimerie/bischwiller","/imprimerie/bitche","/imprimerie/bobigny","/imprimerie/bogny-sur-meuse","/imprimerie/boulay-moselle","/imprimerie/bouligny","/imprimerie/bourgoin-jallieu","/imprimerie/briey","/imprimerie/brumath","/imprimerie/brunstatt-didenheim","/imprimerie/calvi","/imprimerie/cavaillon","/imprimerie/cayenne","/imprimerie/ceret","/imprimerie/cernay","/imprimerie/chamonix-mont-blanc","/imprimerie/champagney","/imprimerie/champigneulles","/imprimerie/chateau-gontier","/imprimerie/chateau-salins","/imprimerie/chateaudun","/imprimerie/cherbourg","/imprimerie/chinon","/imprimerie/clichy","/imprimerie/clouange","/imprimerie/cluses","/imprimerie/confolens","/imprimerie/cormontreuil","/imprimerie/corte","/imprimerie/creutzwald","/imprimerie/decize","/imprimerie/descartes","/imprimerie/dieuze","/imprimerie/dombasle-sur-meurthe","/imprimerie/douai","/imprimerie/dzaoudzi","/imprimerie/eckbolsheim","/imprimerie/ensisheim","/imprimerie/epinay-sur-seine","/imprimerie/erstein","/imprimerie/etain","/imprimerie/fameck","/imprimerie/faulquemont","/imprimerie/fecamp","/imprimerie/firminy","/imprimerie/fismes","/imprimerie/fleurance","/imprimerie/florac","/imprimerie/florange","/imprimerie/fort-de-france","/imprimerie/freyming-merlebach","/imprimerie/frouard","/imprimerie/fumay","/imprimerie/geispolsheim","/imprimerie/givet","/imprimerie/gourdon","/imprimerie/gray","/imprimerie/guebwiller","/imprimerie/guenange","/imprimerie/habsheim","/imprimerie/hagondange","/imprimerie/hayange","/imprimerie/heillecourt","/imprimerie/hoenheim","/imprimerie/homecourt","/imprimerie/honfleur","/imprimerie/issy-les-moulineaux","/imprimerie/jarville-la-malgrange","/imprimerie/joeuf","/imprimerie/joinville","/imprimerie/jussey","/imprimerie/kingersheim","/imprimerie/koungou","/imprimerie/kourou","/imprimerie/la-baule-escoublac","/imprimerie/la-defense","/imprimerie/laxou","/imprimerie/le-ban-saint-martin","/imprimerie/le-blanc-mesnil","/imprimerie/le-gosier","/imprimerie/le-lamentin","/imprimerie/le-robert","/imprimerie/le-tampon","/imprimerie/lens","/imprimerie/les-abymes","/imprimerie/levallois-perret","/imprimerie/libourne","/imprimerie/lievin","/imprimerie/ligny-en-barrois","/imprimerie/liverdun","/imprimerie/longwy","/imprimerie/loudun","/imprimerie/ludres","/imprimerie/lure","/imprimerie/lutterbach","/imprimerie/maizieres-les-metz","/imprimerie/mamoudzou","/imprimerie/marange-silvange","/imprimerie/marly","/imprimerie/marnay","/imprimerie/marvejols","/imprimerie/matoury","/imprimerie/mauriac","/imprimerie/maxeville","/imprimerie/molsheim","/imprimerie/mont-saint-martin","/imprimerie/montbrison","/imprimerie/morhange","/imprimerie/morlaix","/imprimerie/mourmelon-le-grand","/imprimerie/moyeuvre-grande","/imprimerie/mundolsheim","/imprimerie/munster","/imprimerie/neuilly-sur-seine","/imprimerie/neuves-maisons","/imprimerie/nogent-haute-marne","/imprimerie/nogent-sur-seine","/imprimerie/noisy-le-grand","/imprimerie/nouzonville","/imprimerie/obernai","/imprimerie/ostwald","/imprimerie/parthenay","/imprimerie/petite-rosselle","/imprimerie/pfastatt","/imprimerie/phalsbourg","/imprimerie/pointe-a-pitre","/imprimerie/poissy","/imprimerie/pompey","/imprimerie/pont-sainte-marie","/imprimerie/pontault-combault","/imprimerie/pontivy","/imprimerie/pontoise","/imprimerie/port-sur-saone","/imprimerie/privas","/imprimerie/reichshoffen","/imprimerie/revin","/imprimerie/ribeauville","/imprimerie/riedisheim","/imprimerie/rioz","/imprimerie/rixheim","/imprimerie/rombas","/imprimerie/rueil-malmaison","/imprimerie/saint-andre-les-vergers","/imprimerie/saint-avold","/imprimerie/saint-chely-d-apcher","/imprimerie/saint-denis-reunion","/imprimerie/saint-germain-en-laye","/imprimerie/saint-laurent-du-maroni","/imprimerie/saint-loup-sur-semouse","/imprimerie/saint-max","/imprimerie/saint-mihiel","/imprimerie/saint-nicolas-de-port","/imprimerie/saint-paul","/imprimerie/saint-paul-reunion","/imprimerie/saint-pierre","/imprimerie/saint-pierre-reunion","/imprimerie/saint-raphael","/imprimerie/sainte-marie-aux-mines","/imprimerie/sainte-menehould","/imprimerie/sainte-savine","/imprimerie/salon-de-provence","/imprimerie/sanary-sur-mer","/imprimerie/sarrebourg","/imprimerie/sartene","/imprimerie/sausheim","/imprimerie/saverne","/imprimerie/savigny-sur-orge","/imprimerie/schoelcher","/imprimerie/selestat","/imprimerie/senlis","/imprimerie/sezanne","/imprimerie/souffelweyersheim","/imprimerie/soultz-haut-rhin","/imprimerie/stenay","/imprimerie/stiring-wendel","/imprimerie/talange","/imprimerie/thann","/imprimerie/tomblaine","/imprimerie/uckange","/imprimerie/valenciennes","/imprimerie/vaucouleurs","/imprimerie/vaulx-en-velin","/imprimerie/vendenheim","/imprimerie/villejuif","/imprimerie/villers-les-nancy","/imprimerie/villerupt","/imprimerie/vouziers","/imprimerie/vrigne-aux-bois","/imprimerie/wasselonne","/imprimerie/wassy","/imprimerie/wintzenheim","/imprimerie/wissembourg","/imprimerie/wittelsheim","/imprimerie/woippy","/imprimerie/yssingeaux","/imprimerie/yutz","/region/guadeloupe","/region/guyane","/region/la-reunion","/region/martinique","/region/mayotte","/ville/algrange","/ville/altkirch","/ville/amneville","/ville/antony","/ville/arcachon","/ville/aubusson","/ville/auray","/ville/autun","/ville/ay-champagne","/ville/baccarat","/ville/bagneres-de-bigorre","/ville/baie-mahault","/ville/bains","/ville/bandol","/ville/bar-sur-aube","/ville/bar-sur-seine","/ville/barr","/ville/basse-terre","/ville/bayeux","/ville/beaucourt","/ville/behren-les-forbach","/ville/benfeld","/ville/betheny","/ville/biarritz","/ville/bischheim","/ville/bischwiller","/ville/bitche","/ville/bobigny","/ville/bogny-sur-meuse","/ville/boulay-moselle","/ville/bouligny","/ville/bourgoin-jallieu","/ville/briey","/ville/brumath","/ville/brunstatt-didenheim","/ville/calvi","/ville/cavaillon","/ville/cayenne","/ville/ceret","/ville/cernay","/ville/chamonix-mont-blanc","/ville/champagney","/ville/champigneulles","/ville/chateau-gontier","/ville/chateau-salins","/ville/chateaudun","/ville/cherbourg","/ville/chinon","/ville/clichy","/ville/clouange","/ville/cluses","/ville/confolens","/ville/cormontreuil","/ville/corte","/ville/creutzwald","/ville/decize","/ville/descartes","/ville/dieuze","/ville/dombasle-sur-meurthe","/ville/douai","/ville/dzaoudzi","/ville/eckbolsheim","/ville/ensisheim","/ville/epinay-sur-seine","/ville/erstein","/ville/etain","/ville/fameck","/ville/faulquemont","/ville/fecamp","/ville/firminy","/ville/fismes","/ville/fleurance","/ville/florac","/ville/florange","/ville/fort-de-france","/ville/freyming-merlebach","/ville/frouard","/ville/fumay","/ville/geispolsheim","/ville/givet","/ville/gourdon","/ville/gray","/ville/guebwiller","/ville/guenange","/ville/habsheim","/ville/hagondange","/ville/hayange","/ville/heillecourt","/ville/hoenheim","/ville/homecourt","/ville/honfleur","/ville/issy-les-moulineaux","/ville/jarville-la-malgrange","/ville/joeuf","/ville/joinville","/ville/jussey","/ville/kingersheim","/ville/koungou","/ville/kourou","/ville/la-baule-escoublac","/ville/la-defense","/ville/laxou","/ville/le-ban-saint-martin","/ville/le-blanc-mesnil","/ville/le-gosier","/ville/le-lamentin","/ville/le-robert","/ville/le-tampon","/ville/lens","/ville/les-abymes","/ville/levallois-perret","/ville/libourne","/ville/lievin","/ville/ligny-en-barrois","/ville/liverdun","/ville/longwy","/ville/loudun","/ville/ludres","/ville/lure","/ville/lutterbach","/ville/maizieres-les-metz","/ville/mamoudzou","/ville/marange-silvange","/ville/marly","/ville/marnay","/ville/marvejols","/ville/matoury","/ville/mauriac","/ville/maxeville","/ville/molsheim","/ville/mont-saint-martin","/ville/montbrison","/ville/morhange","/ville/morlaix","/ville/mourmelon-le-grand","/ville/moyeuvre-grande","/ville/mundolsheim","/ville/munster","/ville/neuilly-sur-seine","/ville/neuves-maisons","/ville/nogent-haute-marne","/ville/nogent-sur-seine","/ville/noisy-le-grand","/ville/nouzonville","/ville/obernai","/ville/ostwald","/ville/parthenay","/ville/petite-rosselle","/ville/pfastatt","/ville/phalsbourg","/ville/pointe-a-pitre","/ville/poissy","/ville/pompey","/ville/pont-sainte-marie","/ville/pontault-combault","/ville/pontivy","/ville/pontoise","/ville/port-sur-saone","/ville/privas","/ville/reichshoffen","/ville/revin","/ville/ribeauville","/ville/riedisheim","/ville/rioz","/ville/rixheim","/ville/rombas","/ville/rueil-malmaison","/ville/saint-andre-les-vergers","/ville/saint-avold","/ville/saint-chely-d-apcher","/ville/saint-denis-reunion","/ville/saint-germain-en-laye","/ville/saint-laurent-du-maroni","/ville/saint-loup-sur-semouse","/ville/saint-max","/ville/saint-mihiel","/ville/saint-nicolas-de-port","/ville/saint-paul","/ville/saint-paul-reunion","/ville/saint-pierre","/ville/saint-pierre-reunion","/ville/saint-raphael","/ville/sainte-marie-aux-mines","/ville/sainte-menehould","/ville/sainte-savine","/ville/salon-de-provence","/ville/sanary-sur-mer","/ville/sarrebourg","/ville/sartene","/ville/sausheim","/ville/saverne","/ville/savigny-sur-orge","/ville/schoelcher","/ville/selestat","/ville/senlis","/ville/sezanne","/ville/souffelweyersheim","/ville/soultz-haut-rhin","/ville/stenay","/ville/stiring-wendel","/ville/talange","/ville/thann","/ville/tomblaine","/ville/uckange","/ville/valenciennes","/ville/vaucouleurs","/ville/vaulx-en-velin","/ville/vendenheim","/ville/villejuif","/ville/villers-les-nancy","/ville/villerupt","/ville/vouziers","/ville/vrigne-aux-bois","/ville/wasselonne","/ville/wassy","/ville/wintzenheim","/ville/wissembourg","/ville/wittelsheim","/ville/woippy","/ville/yssingeaux","/ville/yutz"];
const REMOVED_GEO_SET = new Set(REMOVED_GEO_PATHS);

// Communes présentes en double dans la base géographique : une seule URL
// indexable, l'autre est redirigée en 301. Synchronisé par generate.ts.
const CITY_SLUG_REDIRECTS = {
  "les-sables-d-olonne": "les-sables-dolonne",
  "mayenne-ville": "mayenne"
};

const HTML_TTL  = 300;       // 5 minutes  — pages HTML
const ASSET_TTL = 31536000;  // 1 an       — assets immuables (hash dans le nom)
const XML_TTL   = 3600;      // 1 heure    — sitemaps & robots.txt

/* ----------------------------------------------------------------------------
 * 2. Référentiel géographique national
 * ------------------------------------------------------------------------- */
const CITIES = ["abbeville","agde","agen","aix-en-provence","aix-les-bains","ajaccio","albert","albertville","albi","alencon","ales","allonnes","amberieu-en-bugey","amboise","amiens","angers","anglet","angouleme","annecy","annemasse","annonay","antibes","argentan","argenteuil","arles","arras","asnieres-sur-seine","aubagne","aubenas","aubervilliers","auch","aulnay-sous-bois","aureilhan","aurillac","auxerre","avignon","avrille","aytre","bagnols-sur-ceze","bains-les-bains","bar-le-duc","bastia","bayonne","beaucaire","beaune","beauvais","belfort","bergerac","besancon","beziers","biguglia","biscarrosse","blagnac","blois","bordeaux","borgo","boulogne-billancourt","boulogne-sur-mer","bourg-en-bresse","bourges","bressuire","brest","briancon","brioude","brive-la-gaillarde","bruyeres","bulgneville","buxerolles","caen","cagnes-sur-mer","cahors","calais","caluire-et-cuire","canet-en-roussillon","cannes","capavenir-vosges","carcassonne","carpentras","castelnaudary","castelsarrasin","castres","cergy","cesson-sevigne","challans","chalon-sur-saone","chalons-en-champagne","chamalieres","chambery","champigny-sur-marne","charleville-mezieres","charmes","chartres","chateau-gontier-sur-mayenne","chateauroux","chatel-sur-moselle","chatellerault","chatenois","chaumont","chelles","chenove","cherbourg-en-cotentin","chevigny-saint-sauveur","cholet","clermont-ferrand","cognac","colmar","colombes","colomiers","commercy","compiegne","concarneau","condom","contrexeville","corbeil-essonnes","corcieux","cornimont","cosne-cours-sur-loire","coulaines","courbevoie","cournon-d-auvergne","couzeix","creil","creteil","darney","dax","delle","dieppe","digne-les-bains","dijon","dinan","dole","dompaire","draguignan","drancy","dreux","dunkerque","echirolles","eloyes","embrun","epernay","epinal","evreux","evry-courcouronnes","figeac","flers","fleury-les-aubrais","foix","forbach","fougeres","fraize","frejus","gaillac","gap","gerardmer","golbey","granges-aumontzey","granville","grasse","grenoble","gueret","guilherand-granges","haguenau","hericourt","herouville-saint-clair","hyeres","illkirch-graffenstaden","illzach","isle","issoire","issoudun","ivry-sur-seine","joigny","joue-les-tours","l-isle-jourdain","la-bresse","la-chapelle-saint-luc","la-fleche","la-roche-sur-yon","la-rochelle","la-seyne-sur-mer","la-souterraine","lamarche","lamballe-armor","lanester","langres","lannion","laon","laval","le-blanc","le-creusot","le-havre","le-mans","le-puy-en-velay","le-thillot","le-tholy","les-ponts-de-ce","les-sables-dolonne","liffol-le-grand","lille","limoges","lingolsheim","lisieux","lons-le-saunier","lorient","lourdes","louviers","luce","lunel","luneville","luxeuil-les-bains","lyon","macon","manosque","mantes-la-jolie","marmande","marseille","martigues","massy","mayenne","meaux","melun","mende","merignac","metz","millau","mirecourt","moissac","monistrol-sur-loire","mont-de-marsan","montargis","montauban","montbeliard","montelimar","monthureux-sur-saone","montigny-les-metz","montlucon","montpellier","montreuil","moulins","mulhouse","muret","nancy","nanterre","nantes","narbonne","neufchateau","nevers","nice","nimes","niort","nomexy","olivet","orange","orleans","oyonnax","pamiers","panazol","paris","pau","perigueux","perpignan","pessac","plerin","plombieres-les-bains","poitiers","pont-a-mousson","pontarlier","porto-vecchio","propriano","provencheres-et-colroy","quimper","rambervillers","raon-l-etape","reims","remiremont","rennes","rethel","reze","riom","roanne","rochefort","rodez","romans-sur-isere","romilly-sur-seine","romorantin-lanthenay","roubaix","rouen","royan","sable-sur-sarthe","saint-amand-montrond","saint-brieuc","saint-chamond","saint-claude","saint-cyr-sur-loire","saint-denis","saint-die-des-vosges","saint-dizier","saint-esteve","saint-etienne","saint-etienne-du-rouvray","saint-flour","saint-girons","saint-herblain","saint-jean-de-la-ruelle","saint-junien","saint-lo","saint-louis","saint-malo","saint-martin-d-heres","saint-maur-des-fosses","saint-nazaire","saint-pierre-des-corps","saint-priest","saint-quentin","saint-sebastien-sur-loire","saintes","sarcelles","sarlat-la-caneda","sarreguemines","sartrouville","saulxures-sur-moselotte","saumur","schiltigheim","sedan","senones","sens","sete","sisteron","soissons","sotteville-les-rouen","soyaux","strasbourg","talant","talence","tarbes","thaon-les-vosges","thionville","thonon-les-bains","thouars","tinqueux","toul","toulon","toulouse","tourcoing","tournefeuille","tours","troyes","tulle","ussel","vagney","valdoie","valence","vandoeuvre-les-nancy","vannes","varennes-vauzelles","vendome","venissieux","ventron","verdun","vernon","versailles","vesoul","vichy","vienne","vierzon","villefranche-de-rouergue","villenave-d-ornon","villeneuve-d-ascq","villeneuve-les-avignon","villeneuve-sur-lot","villeurbanne","vincey","vitre","vitry-le-francois","vitry-sur-seine","vittel","voiron","wittenheim","xertigny"];

const DEPARTMENTS = ["ain","aisne","allier","alpes-de-haute-provence","alpes-maritimes","ardeche","ardennes","ariege","aube","aude","aveyron","bas-rhin","bouches-du-rhone","calvados","cantal","charente","charente-maritime","cher","correze","corse-du-sud","cote-d-or","cotes-d-armor","creuse","deux-sevres","dordogne","doubs","drome","essonne","eure","eure-et-loir","finistere","gard","gers","gironde","haut-rhin","haute-corse","haute-garonne","haute-loire","haute-marne","haute-saone","haute-savoie","haute-vienne","hautes-alpes","hautes-pyrenees","hauts-de-seine","herault","ille-et-vilaine","indre","indre-et-loire","isere","jura","landes","loir-et-cher","loire","loire-atlantique","loiret","lot","lot-et-garonne","lozere","maine-et-loire","manche","marne","mayenne","meurthe-et-moselle","meuse","morbihan","moselle","nievre","nord","oise","orne","paris","pas-de-calais","puy-de-dome","pyrenees-atlantiques","pyrenees-orientales","rhone","saone-et-loire","sarthe","savoie","seine-et-marne","seine-maritime","seine-saint-denis","somme","tarn","tarn-et-garonne","territoire-de-belfort","val-d-oise","val-de-marne","var","vaucluse","vendee","vienne","vosges","yonne","yvelines"];

const REGIONS = ["auvergne-rhone-alpes","bourgogne-franche-comte","bretagne","centre-val-de-loire","corse","grand-est","hauts-de-france","ile-de-france","normandie","nouvelle-aquitaine","occitanie","pays-de-la-loire","provence-alpes-cote-d-azur"];

// Thèmes / collections (slugs des pages /themes/:slug). Synchronisé par
// scripts/seo/generate.ts avec les thèmes prérendus.
const THEMES = ["easter","events","hospitality-industry","interior-and-decoration-theme","new-and-updated","new-years-resolutions","office-theme","sale","summer-theme","sustainable","valentine","verkiezingsdrukwerk"];

/* ----------------------------------------------------------------------------
 * 3. Arborescence du catalogue : services, catégories & sous-catégories
 * ------------------------------------------------------------------------- */
const SERVICES = [
  "impression-numerique", "grand-format", "supports-publicitaires", "personnalisation"
];

const CATEGORIES = [
  "impression-papier", "publicite-exterieure", "publicite-interieure", "etiquettes-stickers",
  "emballages-sacs", "objets-publicitaires-cadeaux", "textiles-accessoires", "panneaux-baches-vinyles-toiles"
];

const SUBCATEGORIES = {
  "impression-papier": ["cartes-visite-enveloppes", "papeterie", "catering-restaurants", "brochures-magazines", "flyers-depliants-affiches", "calendriers", "courriers-creatifs"],
  "publicite-exterieure": ["stop-trottoirs-panneaux", "panneaux-accessoires-ext", "tonnelles-mobilier-exterieur", "drapeaux-beachflags-accessoires", "bannieres-structures-fixation"],
  "publicite-interieure": ["kakemono", "toiles-textiles-deco-interieure", "presentoirs-materiel-plv", "panneaux-accessoires-int", "stands-materiel-expo", "mobilier-interieur", "roll-ups"],
  "etiquettes-stickers": ["accessoires-autocollants", "petits-autocollants", "autocollants-grand-format", "rubans-adhesifs", "films-adhesifs-type", "autocollants-rouleaux"],
  "emballages-sacs": ["sacs-tote-bags", "emballages-alimentaires", "emballages-expedition", "emballages-cadeaux"],
  "objets-publicitaires-cadeaux": ["saisonnalite", "gadgets", "bien-etre", "nourriture-boissons", "articles-papeterie", "verrerie-vaisselle-gourdes", "general"],
  "textiles-accessoires": ["marquage-transferts-textiles", "accessoires", "textiles-bain", "cuisine-sejour", "vetements", "produits-bebes", "textiles-sport"],
  "panneaux-baches-vinyles-toiles": ["toiles-textiles", "films-adhesifs", "lookbooks", "panneaux-accessoires", "baches-banderoles"]
};

/* ----------------------------------------------------------------------------
 * 4. Produits Print.com (slugs des fiches /products/:slug)
 * ------------------------------------------------------------------------- */
const PRODUCTS = ["a-board-panel-clips","a-displays","abri-posters","acoustic-deskdividers","acoustic-filling","acoustic-hanging-frames","acoustic-roomdividers","acoustic-wall-frames","acrylic-photo-prints","adhesive-hanger","adhesive-magnet","aftersun-mousse","air-cushion-envelopes","airtex","alicante-bamboo-pen","alicante-metal-stylus-pen","all-over-laminated-stapled-magazines","all-over-laminated-wire-o-magazines","all-over-printed-envelopes","allegra-wine-glass-35cl","aluminium-floating-frames","aluminium-sport-bottle","aluminum-bottle-with-carabiner","americano","americano-cortado","americano-expresso","americano-medio","apple-elderberry-juice-200ml","apple-juice-200ml","apron-all-over","apron-basic-1","apron-denim-1","apron-premium-1","as-drinking-bottle","avery-rpet-drinking-bottle","backlit","backpacks","balloons","bamboo-skewer","bamboo-straw","bamboo-sunglasses","banner-flags","banner-frame","banner-pole-brackets","banners","banners-sign-lookbook","bar-aprons-long","bar-aprons-mid-length","bar-aprons-short","baseplate-side-textile-frame","baseplate-textile-frame","basic-advent-calendar","basic-cap","basic-key-ring","basic-m3l","basic-month-calendars","basic-notebook","basic-pen-sen-soft","bath-mat","bathrobe","beach-balls","beach-tennis-set","beach-towels","beachflag-bags","beachflag-poles","beachflag-rotators","beachflags","beanbags","beer-crate","beer-glasses","beer-mats","belo-isolated-bottle","bib-basic-1","big-towels","biond-vinyl","blackback","blanket-all-over-1","blanket-fleece-3","blind-banner-frame","blind-frame-banner","blisy-banner","blisy-frame","blocknotes","blueprints","board-backed-envelopes","boerke-beer-glass-33cl","bookmarks","books","bottle-opener","bottle-opener-key-ring","bottleopener-m3l","bounded-magazines","boxes-fefco-0201-digital","boxes_with_two_lids","brace-tumbler","bucket-hats","budget-pen-contour","budget-pen-contour-silver","bungee-cord","bunting-flags","bureau-calendar","burger-boxes","business-stationery","businesscard-boxes","businesscards","buttons","c-hooks","camelbak-chute-mag","camelbak-hot-cap","canvas","canvas-beach-bags","canvas-print","canvas-print-floating-frame","canvas-shopping-bags","canvas-tote-bags","cap-opener","car-stickers","carabiner-hook","carafes","carbon-copy-pads","carbon-copy-pads-loose","card-sets","card-sleeve-flipcover","cardboard-photo-frame","cardboard-roller-banners","cardboard-strut","carpenter_pencil","carrying-trays","carwrap","ceiling-clip","ceiling-hanger","celebrations-box","ceramic-tiles","chalk-paper","change-card","childrens-safety-vest","choco-bar-easter","choco-chick-easter","choco-eggs-bag-easter","choco-eggs-box-easter","choco-eggs-jar-easter","choco-truffle-easter","chocolate-bar-large","chocolate-boxes","chocolate-christmas-sleeve","chocolate-heart-sleeve","chocolate-letter-sleeve","chocolate-mountain-cookies","chocolates","chopsticks","christmas-hats","christmas-sweater","chromaluxe-metal-prints","chrome-pen-raja","chrome-pet-vinyl","chunky-knitted-scarf","cinnamon-stars","classic-drink-deckchair","classic-knitted-scarf","classico-longdrink-glass-32cl","clearview-vinyl","click-clack-can","clipboard-mdf","coaster-opener","coffee-cookies","coffee-paper-cups","coffee-sets","color-cap-flat-electronic","colored-envelope","colored-mug","colored_pencils","colour-mix-sunglasses","cone-bags","construction-fence-banners","consumption-vouchers","contour-extra-touch-pens","contour-hard-pen","contour-pen","cork-notebook","corrugated-cardboard","cotton-bags-drawstring","cotton-gymsac","cotton-notebook","cotton-strap-beach-bags","cotton-tote-bags-all-over","cotton-tote-bags-long","counters","cricket-original","cross-base-fiberglass-poles","cross-base-foldable","crowd-fence-banners","cube-boxes","cube-calendar","cube-notes","cushions","custom-banner","custom-mugs","cutlery-pouches","deckchair","decotex","delivery-displays","deluxe-drinking-bottle","desk-month-calendar","desk-pads","dextro-energy","diaries","dibond","dibond-butler-finish","dibond-coating","directors-chair","dispa","display-board","display-cards","display-cube","display-standing","display-standing-triangle","display-triangle","disposable-rain-poncho","doming-stickers","door-hangers","dot-vinyl","double-knit-thinsulate-hats","double-sided-window-stickers","drinking-glasses","duo-deckchair","duo-knitted-scarf","duo-paraplu","duvet-covers","easels","easter-bunny-with-sleeve","easter-eggs","election-boards","election-flyers-fr","enamel-mug","energy-drink-250ml","envelopes-with-side-fold","ersatz-paper","etched-glass-film","eve-pen","extreme-grip-stickers","fabrics","facade-banner","facade-banner-system","facade-flags","facade-letters","facade-pole-holder","face-paint-stick","fairtrade-cotton-tote-bag","falconetti-paraplu-130","fan","fan-rainbow","fc-transfer","felt-bags-knotted-strings","felt-shopping-bags","felt-tote-bags","filled-gingerbread-heart","flag","flag-chain-weight","flag-counter-weight","flag-counter-weight-bar","flag-counter-weight-rotating-ring","flag-elastic-mast-strap","flag-fixers","flag-pet","flag-plastic-mast-strap","flag-skewer","flagclips","flat-cubes","flat-cut-letters","fleece-scarf","flexible-pvc","flexxs-application-set","flexxs-cleaner","flexxs-felt","flexxs-glue","flexxs-glue-heavy-spray","flexxs-primer","flexxs-sealer","flexxs-squeegee-straight-edge","flexxs-wallfinish","flip-covers","flip-flops","floor-decal","floor-mat-all-over","floor-vinyl","fluor-stickers","flyers","foam-board","foil-posters","foldable-banners","foldable-led-frames","folder-display","folders","folding-rulers","food-box","food-wrappers","foot-plates","forex","forex-black","forex-re","fragrance-sticks","framed-posters","free-standing-banner-frame","free-standing-led-frames","french-fries-boxes","frisbee","fruit-gummy","fruit-gummy-honey-bears","fruit-gummy-juice-bears","fruit-gummy-vegan-bears","fut-cards","garden-poster","garden-signs","geckotex","gibraltar-stackable-glass-30cl","gift-bag","gift-bag-bow","gift-wrapping","giftbox-with-lid","giftcard-holders","gingerbread-in-can","glacier-drinking-bottle","glass-bamboo-teabottle","glass-bottle","glass-water-bottle-330ml","glass-water-bottle-750ml","glove-touch","golfparaplu-windproof","grass-paper-notebook","ground-drill","ground-spike-fiberglass-poles","growing-paper-cards","growing-paper-envelopes","grs-pp-sunglasses","guest-towels","hammock-polycotton","hand-lotion","hand-lotion-bottle","hand-soap-bottle","handysticks","hanging-aluminum-frame","hanging-banners","hangtags","happy-hardcolor-pen","happy-pens","happy-pens-recycled","hardcolour-bar-pen","hardcover-books","hardcover-calendar","hd-metal-prints","headbands","heart-can","helsinki-rvs-bottle","hexagon-pen-holder","hexagon-spacers","high-quality-photo-acrylic","hinge-can","hockers","hockers-cardboard","holographic-stickers","holographic-wristbands","hoodie-basic-1","hoodie-basic-2","hoodie-basic-3","hoodie-basic-4","hoodie-basic-5","hoodie-basic-6","hoodie-budget-2","hoodie-budget-3","hoodie-budget-4","hoodie-budget-6","hoodie-budget-7","hoodie-budget-8","hoodie-premium-1","hoodie-premium-2","hoodie-premium-3","hoodie-premium-4","hoodie-premium-5","hoodie-premium-7","hoodie-premium-8","hoodie-premium-9","hpl-trespa","ice-cream-cups-flexo","ice-cream-cups-offset","ice-scraper-glove","ice-scraper-transparant","ice-scraper-triangle","indoor-carpet","induction-protectors","inflatable-hammocks","info-frames","info-stands","info-stands-deluxe","inhaker-caps-baseplate","inhaker-christmas-tree","inhaker-connectors","inhaker-demo-kit-prints","inhaker-folder-displays","inhaker-foot-plates","inhaker-hooks-adhesive-strip","inhaker-poles","inhaker-stand","inhaker-weft-caps","insulated-stainless-steel-bottle","insulating-bottle-double-walled","interchangable-sling-deckchair","jbl-go-essential","jump-cubes","jute-bag-cotton","jute-bags","key-chain","key-ring-bottle-opener","key-ring-trolley-euro-token","kids-deckchair","kiosk-flag","knitted-hats-with-patch","label-dispenser","labels-on-roll","lamppost-signs","laptop-sleeve","laptop-sleeve-lining","latte-mug-small","led-frame-counters","led-frames","letterbox-box-with-lid","letterbox-toner","lifesizers","lightbox-posters","lintec-vinyl","lip-balm","longlife","loose-inserts-pavement-boards","luggage-tags","lunch-boxes","lunch-boxes-with-handle","luxe-metal-pen","luxurious-businesscards","luxurious-folder-displays","luxurious-postcards","luxury-paper-bag","luxury-paper-bag-duplex","luxury-paper-bag-recycled","luxury-paper-bag-screenprint","luxury-paper-bag-straw","luxury-paper-bag-studs","luxury-paper-bag-window","m-and-m-bag","magnet-foil","magnet-posters","magnetic-gift-boxes","magnetic-gift-boxes-handles","mailingbox-inkjet","maps","mats","matt-aluminium-pen","memory-cards","mentos-big-rolls","mentos-chewing-gum","mentos-rolls","menus","mepal-drinking-bottle","mesh","mesh-cap","metal-baseplate-fiberglass-poles","metal-baseplate-heavy-fiberglass-poles","metal-pen","micro-deckchair","mini-backpack","mini-magazines","minimax-opvouwbare-paraplu","month-calendars","mounting-template","mousepad-hardtop","mousepad-inserts","mugs","multiloft","multiloft-businesscards","namebadges","nameplate-holders","nameplates","napkin-airlaid","napkin-tissue","napkin-wrapper","neon-posters","newspaper","non-woven-cooler-bags","non-woven-kraft-bag","non-woven-shoppingbag","notebook-canvas","notebook-felt","notebook-rpet-cover","nylon-spacers","nylon-spacers-glue","olive-oil","olive-salt-pepper-tubes","one-way-vision-vinyl","open-close-paraplu","oracal-colour-swatches","oreo-keks","original-knitted-hats","outdoor-carpet","outdoor-textile-stretcher-frames","panel-hanging-plates","paper-air-cushion-envelopes","paper-bag","paper-bag-flat-loop","paper-bag-flat-loop-digital","paper-bags-twisted-offset","paper-coasters","paper-food-bag","paper-mailbag","paper-mailbag-inkjet","paper-sign-lookbook","paper-winebag-twisted","parasol","pavement-board","pavement-sign-posters","pavement-signs-a-board","pavement-signs-swing-base","pavement-signs-water-tank","pavement-signs-water-tank-premium","pe-grip-bottle","pen-apollo-hardcolor","pen-baron","pen-contour-rpet","pen-kific","pen-kific-r-abs","pen-senator-nature-plus","pen-senator-super-hit-eco","pencil-case","pencil_eraser","pencil_wood","peppermint-roll","perfax-brush","perfax-glue","perfax-knife","perfax-roller","perfax-seam-roller","perfax-spatula","personalised-wine-bottles","pes-outdoor","pet-felt","pet-felt-letters","pet-felt-mounting-kit","pet-felt-sample-chain","pet-felt-suspension-kits","pet-felt-wall-panels","photo-aluminium","photo-cardboard","photo-decotex","photo-dibond","photo-foamed-pvc","photo-poster","photo-stretcher-frame","photo-tiles","photo-wallpaper","picnic-blanket","pillow-packs","pillow-packs-kraft","pizza-slice-holders","placemats","plano-printsheets","plastic-bottle","plastic-drinkingbottle","plastic-water-bottle-330ml","plastic-water-bottle-500ml","plastic-wristbands","plates","play-mat","playing-cards","plexiglass","poke-bowls","pole-flags","poles","polo-basic-2","polo-basic-4","polo-basic-5","polo-basic-6","polo-basic-7","polo-basic-8","polo-basic-9","polo-budget-1","polo-budget-2","polo-budget-3","polo-budget-4","polo-budget-5","polo-budget-6","polo-budget-7","polo-budget-9","polo-premium-2","polo-premium-3","polo-premium-4","polo-premium-5","polo-premium-6","polo-premium-7","polyester-beach-bags","polyester-gymsac","polyester-morf","polypropylene","polypropylene-insulation-mug","polystone-block-stand","polystyrene","pop-up-card","pop-up-house","popcorn-boxes","popup-wall","portable-electrical-fans","postcards","postcards-with-envelopes","poster-holders","posterclamp","posters","powerbank-bamboo","powerbank-solar","powerbank-wireless","powerbank-wireless-magnetic","pp-shopper","premium-advent-calendar","premium-key-ring","premium-socks","presentation-folders","prince-cookies","print-lookbook","printed-binder-filler","printed-envelopes","printed-fan-deck","printed-letterheads","printing-paper","product-display","promo-knitted-scarf","promotionroll","puzzles","puzzles-1000","pvc-510","pvc-610","pvc-cards","pyramid-corner-shelf","pyramid-display","quartet-cards","raffle-tickets","rally-shield","re-board","re-board-christmas","re-board-foot-plates","re-board-seasonal","real-estate-signs","real-estate-signs-flat","recycled-bag","recycled-cardboard-notebook","recycled-gymsac","recycled-leather-notebook","recycled-pu-notebook","reusable-cups","reusable-cups-all-over","reusable-hotcups","ribbon","ribbon-color-swatch","rigid-lookbook","ring-binders","roll-up-banner-light","roll-up-cassettes","roller-banners","rolltop-bags","romper-basic-1","romper-basic-2","romper-rebel03","roughmark-vinyl","round-tier-shelf","rpet-bamboo-bottle","rpet-notebook","rpet-sunglasses","ruler","rvs-bamboo-teabottle","rvs-bottle-bamboo-lid","rvs-bottle-double-walled","rvs-bottle-gloss","rvs-bottle-silk","rvs-straw","safety-stickers","safety-vests","sample-bags-envelopes","satin-bag","scented-candles","seg-fabrics","segrollr","self-adhesive-posters","shelf-strips","shipping-boxes","shipping-boxes-digital","shipping-labels","shot-glasses-set","show-cards","sign-holder","sign-holder-deluxe","sign-lookbook","signing","silver-cap-flat-electronic","single-folder-displays","site-fence-banners","sky-dancers","skydancer-blower","skydancer-blower-cover","skydancer-led","sleeves","slider-boxes","slider-card","slipcases","smoothie-200ml","snack-boxes","snack-trays","snap-frame","snap-frames-colour","snap-frames-led","snap-frames-waterproof","snapback-cap","snowstar-hats","softshell-jacket-with-hood","softshell-morf","spacers","spandex-table-covers","special-print-lookbook","spine-labels","splashback","sport-shirt-basic-1","sport-shirt-basic-2","sport-shirt-budget-1","sport-shirt-budget-2","sport-shirt-premium-2","sport-towels","sports-bags","sports-field-board","sports-field-brackets","sports-wristbands","spunpolyester","square-peppermint-pack","squarefold-magazines","squeegee-felt-strip","stackable-mug","stackable-pos-displays","stainless-steel-bottle-insulated","stamps","stamps_colop_classic","stamps_colop_expert","stamps_colop_printer","stamps_trodat_printy","stamps_trodat_proffesional","stapled-magazines","stapled-wall-calendar","static-film","steel-plate-17","stick-flags","sticker-sheets","sticker-vinyl","stickers","sticky-notes","stormfix","sublimation-puzzles","sublimation-puzzles-heart-shaped","subyard-buckle","subyard-safety","subyard-safety-buckle","subyard-standard","suction-cup-hooks","suction-cup-windowflag-stick","suction-cup-with-thread","suitcase-peppermint-pack","sun-visor","sunglasses","sunglasses-flag","sunscreen","sunscreen-key-chain","suprafleece-scarf","suspended-ceiling-magnets","suspension-set-canvas","sweater-basic-1","sweater-basic-2","sweater-basic-3","sweater-budget-2","sweater-budget-3","sweater-budget-4","sweater-budget-5","sweater-budget-7","sweater-budget-8","sweater-premium-1","sweater-premium-2","sweater-premium-3","sweater-premium-4","sweater-premium-5","sweater-premium-7","sweater-premium-8","t-shirt-basic-1","t-shirt-basic-3","t-shirt-basic-4","t-shirt-basic-6","t-shirt-basic-7","t-shirt-basic-8","t-shirt-basic-9","t-shirt-basic-workwear-1","t-shirt-budget-1","t-shirt-budget-10","t-shirt-budget-3","t-shirt-budget-4","t-shirt-budget-5","t-shirt-budget-7","t-shirt-budget-8","t-shirt-budget-9","t-shirt-premium-1","t-shirt-premium-10","t-shirt-premium-11","t-shirt-premium-12","t-shirt-premium-13","t-shirt-premium-4","t-shirt-premium-5","t-shirt-premium-6","t-shirt-premium-7","t-shirt-premium-8","t-shirt-premium-9","table-flag","table-roll-up-banner","table-stands","tablecloth","tablecloth-indoor","tabs","tacx-shanti-500","tacx-shanti-750","tacx-shiva-500","tacx-shiva-750","tacx-shiva-o2-500","tacx-shiva-o2-750","tape","tea-sets","tea-tubes","tear-off-calendars","tear-resistant-stapled-magazines","telecard","telescopic-backdrops","telescopic-boxes","tent-heaters","tent-lighting","tent-weight-plates","textile-placemats","textile-stickers","textile-stretcher-a-boards","textile-stretcher-frames","textmarker","tic-tac-box","tic-tac-wrapped","tickets","tiewraps","tire-base","tissue-boxes","tissue-paper","top-boards-pavement-sign","torch-key-ring","torch-key-ring-bottle-opener","tote-bags-with-all-over-printing","totem-displays","towel","towel-all-over-1","trainings-vest","trainingsvest","travel-pillow","triaflex-banner","triaflex-frame","triple-basic-folder-display","triple-deluxe-folder-display","tritan-bottle","tritan-milkbottle","tritan-rvs-bottle","trolley","tubes-giftset","tumbler-tuesday","tumbler-with-flip-lid","tumbler-with-handle","tumbler-with-handle-stainless-steel","tyvek-wristbands","umbrella-base","umbrella-base-45","usb-hubs","usb-sticks-bamboo","usb-sticks-creditcard","usb-sticks-twister","vertical-pole-flags","vinga-drinking-bottle","vinyl-cut-letters","vinyl-wristbands","wall-circles","wall-coverings-sign-lookbook","wall-graphics","wall-mount-beachflags","wall-mount-textile-frame","wall-signs","wallpaper","wallpaper-circles","wallpaper-samples","washcloth","water-bag","water-bag-black","water-bottle-infuser","water-cartons","waterproof-posters","whiteboard-kits","whiteboards-premium","window-curtains","window-flag","window-sticker","wine-bags","wine-cooler","wine-glasses","wine-hang-tags","wine-packaging","wine-set","wineboxes-basic-wood","wineboxes-corrugated","wineboxes-pet-felt","winter-deckchair","wire-o-desk-calendars","wire-o-magazines","wire-o-wall-calendar","wireless-speaker","with-compliment-cards","wobblers","wooden-block-stand","wooden-clip-pen","wooden-postcards","woven-wristbands","x-banner-system","x-banners","x-tens-banner","x-tens-frame","xl-deckchair","xxl-deckchair","yupo-vinyl","z-folds","zipped-hoodie-basic-1","zipped-hoodie-basic-2","zipped-hoodie-basic-3","zipped-hoodie-basic-4","zipped-hoodie-budget-1","zipped-hoodie-budget-2","zipped-hoodie-budget-3","zipped-hoodie-budget-4","zipped-hoodie-budget-5","zipped-hoodie-premium-1","zipped-hoodie-premium-2","zipped-hoodie-premium-3","zipped-hoodie-premium-4","zipped-sweater-basic-1","zipped-sweater-budget-1","zipper-banners","zipper-barriers","zipper-walls","zipper-walls-led"];
const PRODUCT_SLUGS = new Set(PRODUCTS);

/* ----------------------------------------------------------------------------
 * 5. Chemins SEO statiques, éditoriaux & sitemaps connus
 * ------------------------------------------------------------------------- */
const STATIC_SEO_PATHS = [
  "/",
  "/catalogue",
  "/impression-numerique",
  "/grand-format",
  "/supports-publicitaires",
  "/personnalisation",
];

const EDITORIAL_PATHS = [
  "/blog",
  "/imprimerie",
  "/livraison",
  "/mentions-legales",
  "/cgv",
  "/politique-retours",
  "/politique-confidentialite",
];

const KNOWN_SITEMAPS = [
  "/sitemap.xml",
  "/sitemaps/static.xml",
  "/sitemaps/categories.xml",
  "/sitemaps/subcategories.xml",
  "/sitemaps/themes.xml",
  "/sitemaps/products.xml",
  "/sitemaps/cities.xml",
  "/sitemaps/departments.xml",
  "/sitemaps/regions.xml",
  "/sitemaps/local-villes-1.xml",
  "/sitemaps/local-villes-2.xml",
  "/sitemaps/local-departements.xml",
  "/sitemaps/local-regions.xml",
];

/* Pages locales : (ville | département | région) × univers / produit phare.
 * Synchronisé automatiquement par scripts/seo/generate.ts. */
const LOCAL_OFFERS = ["affiches","baches-publicitaires","beach-flags","brochures","cartes-de-visite","depliants","emballages-sacs","etiquettes-stickers","flyers","impression-papier","mugs-personnalises","objets-publicitaires","panneaux-baches-grand-format","papier-en-tete","publicite-exterieure","publicite-interieure-plv","roll-up","sacs-en-toile","stickers","textiles-personnalises"];
const LOCAL_OFFER_SET = new Set(LOCAL_OFFERS);
const CITY_SET = new Set(CITIES);
const DEPARTMENT_SET = new Set(DEPARTMENTS);
const REGION_SET = new Set(REGIONS);

/** /ville/:slug/:offre, /departement/:slug/:offre, /region/:slug/:offre */
function isLocalOfferPath(pathname) {
  const p = pathname.replace(/\/$/, "").split("/").filter(Boolean);
  if (p.length !== 3 || !LOCAL_OFFER_SET.has(p[2])) return false;
  if (p[0] === "ville") return CITY_SET.has(p[1]);
  if (p[0] === "departement") return DEPARTMENT_SET.has(p[1]);
  if (p[0] === "region") return REGION_SET.has(p[1]);
  return false;
}

/* Ensemble de tous les chemins SEO gérés (lookup O(1)). */
const MANAGED_SEO_PATHS = new Set([
  ...STATIC_SEO_PATHS,
  ...EDITORIAL_PATHS,
  "/themes",
  ...THEMES.map((s) => `/themes/${s}`),
  ...CITIES.map((s) => `/ville/${s}`),
  ...DEPARTMENTS.map((s) => `/departement/${s}`),
  ...REGIONS.map((s) => `/region/${s}`),
  ...CATEGORIES.map((s) => `/categorie/${s}`),
  ...Object.entries(SUBCATEGORIES).flatMap(([parent, children]) =>
    children.map((child) => `/categorie/${parent}/${child}`)
  ),
  ...PRODUCTS.map((s) => `/products/${s}`),
]);

/* ----------------------------------------------------------------------------
 * 6. Helpers de classification des chemins
 * ------------------------------------------------------------------------- */

/** Fiche produit valide : /products/:slug connu du catalogue. */
function isProductDetail(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  return parts.length === 2 && parts[0] === "products" && PRODUCT_SLUGS.has(parts[1]);
}

/** Chemins dynamiques à ne JAMAIS mettre en cache. */
function isNoCachePath(pathname) {
  if (isProductDetail(pathname)) return false;
  return (
    pathname === "/cart" ||
    pathname === "/checkout" ||
    pathname === "/payment-success" ||
    pathname === "/auth" ||
    pathname === "/unsubscribe" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/rest/") ||
    pathname.startsWith("/functions/")
  );
}

/** Asset statique immuable (hash dans le nom de fichier). */
function isImmutableAsset(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    /\.(?:js|mjs|css|woff2?|ttf|otf|eot|png|jpe?g|webp|avif|gif|svg|ico|map)$/i.test(pathname)
  );
}

/** robots.txt ou un sitemap XML. */
function isXmlOrRobots(pathname) {
  return (
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.startsWith("/sitemaps/")
  );
}

/** Catégorie ou sous-catégorie valide : /categorie/:cat[/:sub]. */
function isManagedCategoryPath(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "categorie") return false;
  if (parts.length === 2) return CATEGORIES.includes(parts[1]);
  if (parts.length === 3) {
    const children = SUBCATEGORIES[parts[1]];
    return Array.isArray(children) && children.includes(parts[2]);
  }
  return false;
}

/**
 * Calcule une cible de redirection 301 pour un ancien chemin / slug.
 * Ne renvoie JAMAIS vers une URL inexistante : si l'équivalent est inconnu,
 * on retombe sur une page générique réelle (/catalogue) plutôt qu'une 404.
 * Retourne null quand aucune redirection ne s'applique.
 */
function computeLegacyRedirect(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  if (parts[0] === "imprimerie" && parts.length === 2) {
    const slug = CITY_SLUG_REDIRECTS[parts[1]] || parts[1];
    if (CITY_SET.has(slug)) return `/ville/${slug}`;
  }

  // Pages géographiques supprimées (DOM-TOM) -> 301 /catalogue.
  if (REMOVED_GEO_SET.has(pathname)) return "/catalogue";

  // Anciens préfixes de fiches produits : /produits/:slug, /produit/:slug,
  // /product/:slug -> /products/:slug (si le produit existe, sinon catalogue).
  if (["produits", "produit", "product"].includes(parts[0]) && parts.length >= 2) {
    let slug = parts[1];
    if (PRODUCT_SLUG_REDIRECTS[slug]) slug = PRODUCT_SLUG_REDIRECTS[slug];
    return PRODUCT_SLUGS.has(slug) ? `/products/${slug}` : "/catalogue";
  }

  // Fiche produit connue mais slug renommé/retiré -> fiche réelle.
  if (parts[0] === "products" && parts.length === 2) {
    const target = PRODUCT_SLUG_REDIRECTS[parts[1]];
    if (target && PRODUCT_SLUGS.has(target)) return `/products/${target}`;
  }

  // Commune dupliquée (deux slugs pour la même ville) -> URL canonique.
  if (parts[0] === "ville" && parts.length === 2) {
    const target = CITY_SLUG_REDIRECTS[parts[1]];
    if (target) return `/ville/${target}`;
  }

  // Ancien préfixe catégorie en anglais/pluriel -> /categorie/...
  if (parts[0] === "categories" && parts.length >= 2) {
    const rebuilt = `/categorie/${parts.slice(1).join("/")}`;
    return isManagedCategoryPath(rebuilt) ? rebuilt : "/catalogue";
  }

  // Anciennes pages services regroupées -> catalogue.
  if (parts[0] === "services" && parts.length >= 2) return "/catalogue";




  return null;
}

/** Espaces d'URL entièrement gérés par le SEO : toute valeur inconnue dans
 *  ces espaces est une vraie 404 (pas un repli SPA / soft-404). */
function isUnknownSeoNamespacePath(pathname) {
  if (isManagedSeoPath(pathname)) return false;
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) return false;
  if (pathname === "/__worker" || isNoCachePath(pathname)) return false;
  if (/\.[a-z0-9]+$/i.test(pathname) || pathname.startsWith("/assets/")) return false;
  return true;
}

const NOT_FOUND_HTML = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="robots" content="noindex, follow"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable | J2L Print</title></head>
<body style="font-family:system-ui,sans-serif;background:#0B0B0B;color:#fff;text-align:center;padding:80px 20px">
<h1 style="color:#FFD100">Page introuvable</h1>
<p>Cette page n'existe pas ou n'est plus disponible.</p>
<p><a style="color:#FFD100" href="/catalogue">Voir le catalogue</a> — <a style="color:#FFD100" href="/">Accueil</a></p>
</body></html>`;


function isCacheableHtml(pathname) {
  if (isNoCachePath(pathname)) return false;
  if (isImmutableAsset(pathname)) return false;
  if (isXmlOrRobots(pathname)) return false;
  return true;
}

/** Page SEO gérée (statique, catégorie ou fiche produit). */
function isManagedSeoPath(pathname) {
  return (
    MANAGED_SEO_PATHS.has(pathname) ||
    pathname === "/products" ||
    Object.hasOwn(CATALOG_CATEGORY_PATHS, pathname) ||
    isLocalOfferPath(pathname) ||
    isManagedCategoryPath(pathname) ||
    isProductDetail(pathname)
  );
}

/**
 * Mappe une URL SEO propre vers son fichier statique prérendu, pour que
 * lorigine serve le vrai HTML (catégorie / ville / …) au lieu de retomber
 * sur le fallback SPA (page daccueil).
 */
function seoOriginPathname(pathname) {
  if (pathname === "/" || !isManagedSeoPath(pathname)) return null;
  if (/\.[a-z0-9]+$/i.test(pathname)) return null;
  return pathname.endsWith("/")
    ? `${pathname}index.html`
    : `${pathname}/index.html`;
}

/** Maillage Search Console (20 liens) : injecté côté HTML uniquement si la page
 *  servie ne contient pas déjà le bloc « Pages recherchées » (aucun doublon). */
const PRIORITY_LINKS = {
 "/catalogue": [
  [
   "imprimerie en ligne J2L Print",
   "/"
  ]
 ],
 "/categorie/impression-papier": [
  [
   "affiche magnétique personnalisée",
   "/products/magnet-posters"
  ],
  [
   "papeterie d'entreprise personnalisée",
   "/products/business-stationery"
  ],
  [
   "bague sandwich personnalisée",
   "/products/food-wrappers"
  ]
 ],
 "/categorie/impression-papier/papeterie": [
  [
   "papeterie d'entreprise personnalisée",
   "/products/business-stationery"
  ]
 ],
 "/categorie/impression-papier/catering-restaurants": [
  [
   "bague sandwich personnalisée",
   "/products/food-wrappers"
  ]
 ],
 "/categorie/impression-papier/flyers-depliants-affiches": [
  [
   "affiche magnétique personnalisée",
   "/products/magnet-posters"
  ]
 ],
 "/categorie/publicite-interieure": [
  [
   "cadre textile tendu personnalisé",
   "/products/textile-stretcher-frames"
  ],
  [
   "toile photo Decotex personnalisée",
   "/products/photo-decotex"
  ]
 ],
 "/categorie/publicite-interieure/toiles-textiles-deco-interieure": [
  [
   "cadre textile tendu personnalisé",
   "/products/textile-stretcher-frames"
  ],
  [
   "toile photo Decotex personnalisée",
   "/products/photo-decotex"
  ]
 ],
 "/categorie/objets-publicitaires-cadeaux": [
  [
   "boîte clic clac publicitaire",
   "/products/click-clack-can"
  ]
 ],
 "/categorie/objets-publicitaires-cadeaux/nourriture-boissons": [
  [
   "boîte clic clac publicitaire",
   "/products/click-clack-can"
  ]
 ],
 "/imprimerie": [
  [
   "imprimerie en ligne J2L Print",
   "/"
  ]
 ],
 "/region/auvergne-rhone-alpes": [
  [
   "impression à Roanne",
   "/ville/roanne"
  ]
 ],
 "/region/grand-est": [
  [
   "imprimerie à Saint-Louis",
   "/ville/saint-louis"
  ],
  [
   "imprimerie à Thionville",
   "/ville/thionville"
  ],
  [
   "imprimerie à Troyes",
   "/ville/troyes"
  ],
  [
   "imprimerie à Reims",
   "/ville/reims"
  ]
 ],
 "/region/nouvelle-aquitaine": [
  [
   "imprimerie à Pau",
   "/ville/pau"
  ]
 ]
};

function injectPriorityLinks(pathname, text) {
  const key = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const links = PRIORITY_LINKS[key];
  if (!links || text.includes("Pages recherchées")) return text;
  const esc = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<section class="seo-links"><h2>Pages recherchées</h2><ul>${links.map(([l, h]) => `<li><a href="${h}">${esc(l)}</a></li>`).join("")}</ul></section>`;
  if (text.includes("</main>")) return text.replace("</main>", `${html}</main>`);
  return text.replace("</body>", `${html}</body>`);
}

/** Réécrit le domaine dorigine vers le domaine canonique dans le HTML. */
function rewriteHtmlDomain(text) {
  return text
    .replaceAll("https://print-pro-link.lovable.app", CANONICAL_ORIGIN)
    .replaceAll("http://print-pro-link.lovable.app", CANONICAL_ORIGIN)
    .replaceAll("print-pro-link.lovable.app", CANONICAL_HOST);
}

/** En-têtes de sécurité appliqués à toutes les réponses. */
function applySecurityHeaders(headers) {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  headers.set("X-Worker", WORKER_VERSION);
}

/** Fetch origine : on joint directement l'hôte Lovable publié. */
function fetchOrigin(originRequest) {
  return fetch(originRequest, { redirect: "follow" });
}


/**
 * AUCUN repli vers la page d'accueil.
 *
 * Pour une URL SEO propre (catégorie, sous-catégorie, ville, département,
 * région, service, thème, fiche produit), on demande UNIQUEMENT le fichier
 * statique prérendu /…/index.html. Toutes ces pages sont prérendues au build :
 *   - si le fichier existe   -> 200 + vrai HTML (title/canonical/H1 propres) ;
 *   - si le fichier manque   -> 404 réel (jamais le shell SPA / la home).
 * /products et ses catégories connues utilisent aussi leur HTML prérendu.
 * Le panier, le devis et les routes techniques conservent leur rendu normal.
 */


/* ----------------------------------------------------------------------------
 * 7. Handler principal
 * ------------------------------------------------------------------------- */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 7.1 — Force HTTPS et redirige www -> apex (301)
    if (url.protocol === "http:" || url.hostname === `www.${CANONICAL_HOST}`) {
      const target = new URL(url.toString());
      target.protocol = "https:";
      target.hostname = CANONICAL_HOST;
      return Response.redirect(target.toString(), 301);
    }

    const { pathname: p } = url;
    const method = request.method.toUpperCase();
    const isRead = method === "GET" || method === "HEAD";

    const normalizedPath = p.replace(/\/+$/, "") || "/";
    const pageRedirect = PAGE_REDIRECTS[normalizedPath];
    if (isRead && pageRedirect) {
      const target = new URL(pageRedirect, CANONICAL_ORIGIN);
      return Response.redirect(target.toString(), 301);
    }

    // 7.1a — Anciens slugs / anciens préfixes d'URL -> 301 vers la page réelle
    // la plus proche (jamais vers une 404). Évite les « Introuvable 404 »
    // remontés par Search Console sur d'anciennes URL encore crawlées.
    if (isRead) {
      const legacyTarget = computeLegacyRedirect(normalizedPath);
      if (legacyTarget && legacyTarget !== normalizedPath) {
        const target = new URL(legacyTarget, CANONICAL_ORIGIN);
        return Response.redirect(target.toString(), 301);
      }
    }

    // 7.1a-bis — Anti soft-404 : une URL inconnue dans un espace SEO géré
    // (/products/:slug, /categorie/…, /ville/…, /departement/…, /region/…,
    // /imprimerie/:slug, /themes/:slug) ne doit JAMAIS servir le shell SPA
    // (page d'accueil, canonical "/" + index,follow). On renvoie une vraie
    // 404 noindex. Les redirections légitimes ont déjà été traitées ci-dessus.
    if (isRead && isUnknownSeoNamespacePath(normalizedPath)) {
      const h = new Headers({
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, follow",
      });
      applySecurityHeaders(h);
      return new Response(method === "HEAD" ? null : NOT_FOUND_HTML, { status: 404, headers: h });
    }




    // 7.1b — Diagnostic public : si cette route affiche l'app ou une 404,
    // le Worker Cloudflare n'est pas déployé/routé sur j2lprint.fr.
    if (p === "/__worker") {
      const h = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-SEO-Managed": "1",
      });
      applySecurityHeaders(h);
      return new Response(JSON.stringify({
        ok: true,
        worker: WORKER_VERSION,
        name: "j2lprint-router",
        host: url.hostname,
        origin: ORIGIN_HOST,
        products: PRODUCTS.length,
        themes: THEMES.length,
        cities: CITIES.length,
        departments: DEPARTMENTS.length,
        regions: REGIONS.length,
        removedGeoPaths: REMOVED_GEO_PATHS.length,
        fallbackToHome: false,
      }), { status: 200, headers: h });
    }

    // 7.2 — Construit la requête vers l'origine Lovable publiée.
    //        Pour une URL SEO propre (catégorie, sous-catégorie, ville,
    //        département, région, service, thème, fiche produit), on demande
    //        EXCLUSIVEMENT le fichier statique prérendu /…/index.html. Aucun
    //        repli vers l'URL propre n'est tenté : si le fichier manque, on
    //        renvoie une vraie 404 (jamais la page d'accueil).
    //        On joint directement print-pro-link.lovable.app afin d'éviter
    //        l'erreur « Project not found » causée par le DNS défaillant de
    //        origin.j2lprint.fr.
    const seoPathname = seoOriginPathname(normalizedPath);
    const originUrl = new URL(request.url);
    originUrl.protocol = "https:";
    originUrl.hostname = ORIGIN_HOST;
    originUrl.port = "";
    originUrl.pathname = seoPathname || url.pathname;
    //        Le Host est celui de l'application Lovable publiée. On conserve
    //        le domaine canonique dans X-Forwarded-Host pour la cohérence.
    const originRequest = new Request(originUrl.toString(), request);
    const fetchRequest = isRead && seoPathname && method === "HEAD"
      ? new Request(originRequest, { method: "GET" }) : originRequest;
    originRequest.headers.set("Host", ORIGIN_HOST);
    originRequest.headers.set("X-Forwarded-Host", CANONICAL_HOST);
    originRequest.headers.set("X-Forwarded-Proto", "https");
    if (fetchRequest !== originRequest) {
      fetchRequest.headers.set("X-Forwarded-Host", CANONICAL_HOST);
      fetchRequest.headers.set("X-Forwarded-Proto", "https");
    }


    // 7.3 — Détecte une session connectée (jamais de cache pour ces requêtes)
    const hasSession =
      request.headers.has("Authorization") ||
      /(?:sb-[^=]+-auth-token|sb-access-token|sb-refresh-token)/.test(
        request.headers.get("Cookie") || ""
      );

    const isHead = method === "HEAD";
    const bypassCache = !isRead || isHead || hasSession || isNoCachePath(normalizedPath);
    if (bypassCache && !isManagedSeoPath(normalizedPath)) {
      const resp = await fetchOrigin(originRequest);
      const out = new Response(resp.body, resp);
      out.headers.set("Cache-Control", "no-store");
      applySecurityHeaders(out.headers);
      return out;
    }

    // 7.4 — Cache edge
    const cache = caches.default;
    const cacheUrl = new URL(url);
    cacheUrl.searchParams.set("__seo_version", WORKER_VERSION);
    const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
    const cached = bypassCache ? null : await cache.match(cacheKey);
    if (cached) {
      const hit = new Response(cached.body, cached);
      hit.headers.set("X-Cache", "HIT");
      return hit;
    }

    const response = await fetchOrigin(fetchRequest);
    const ct = response.headers.get("Content-Type") || "";

    // 7.5 — Sitemaps & robots.txt
    if (isXmlOrRobots(p)) {
      const body = await response.text();
      const h = new Headers(response.headers);
      if (p.endsWith(".xml")) h.set("Content-Type", "application/xml; charset=utf-8");
      else h.set("Content-Type", "text/plain; charset=utf-8");
      h.set("Cache-Control", `public, max-age=${XML_TTL}`);
      h.set("X-Cache", "MISS");
      applySecurityHeaders(h);
      const out = new Response(body, { status: response.status, headers: h });
      if (!bypassCache && response.status === 200) ctx.waitUntil(cache.put(cacheKey, out.clone()));
      return out;
    }

    // 7.6 — Assets immuables
    if (isImmutableAsset(p)) {
      const h = new Headers(response.headers);
      h.set("Cache-Control", `public, max-age=${ASSET_TTL}, immutable`);
      h.set("X-Cache", "MISS");
      const out = new Response(response.body, { status: response.status, headers: h });
      if (!bypassCache && response.status === 200) ctx.waitUntil(cache.put(cacheKey, out.clone()));
      return out;
    }

    // 7.7 — Pages HTML (réécriture domaine + marquage SEO)
    if (ct.includes("text/html")) {
      let body = await response.text();
      body = rewriteHtmlDomain(body);
      // Refuse a hosting fallback that falsely claims a managed page is home.
      const expectedCanonical = `${CANONICAL_ORIGIN}${CATALOG_CATEGORY_PATHS[normalizedPath] || normalizedPath}`;
      const canonicalTags = body.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi) || [];
      const matchesCanonical = canonicalTags.some((tag) => {
        const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
        return href === expectedCanonical;
      });
      if (isManagedSeoPath(normalizedPath) && response.status === 200 && !matchesCanonical) {
        const h = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "300" });
        applySecurityHeaders(h);
        return new Response(isHead ? null : "<!doctype html><html lang=\"fr\"><head><title>Page temporairement indisponible | J2L Print</title></head><body><h1>Page temporairement indisponible</h1><p>Veuillez réessayer dans quelques instants.</p></body></html>", { status: 503, headers: h });
      }
      if (matchesCanonical) {
        body = body.replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, "")
          .replace(/<\/head>/i, `<link rel="canonical" href="${expectedCanonical}"></head>`);
      }
      if (response.status === 200) body = injectPriorityLinks(p, body);
      const h = new Headers(response.headers);
      h.delete("Content-Length");
      const cacheable = !bypassCache && isCacheableHtml(normalizedPath) && response.status === 200;
      if (cacheable) h.set("Cache-Control", `public, max-age=${HTML_TTL}`);
      else h.set("Cache-Control", "no-store");
      h.set("X-SEO-Managed", isManagedSeoPath(normalizedPath) ? "1" : "0");
      h.set("X-Cache", "MISS");
      applySecurityHeaders(h);
      const out = new Response(isHead ? null : body, { status: response.status, headers: h });
      if (cacheable) ctx.waitUntil(cache.put(cacheKey, out.clone()));
      return out;
    }

    // 7.8 — Tout le reste : pas de cache
    const h = new Headers(response.headers);
    h.set("Cache-Control", "no-store");
    h.set("X-Cache", "BYPASS");
    return new Response(response.body, { status: response.status, headers: h });
  },
};
