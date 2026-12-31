// Dynamic SEO metadata & Schema.org JSON-LD manager for Kami Wald showcase site

export type SiteRoute =
  | 'home'
  | 'waldy'
  | 'vol-vers-pluton'
  | 'agouti'
  | 'k1-studio'
  | 'skouar'
  | 'lugdunum'
  | 'arvor'
  | 'confidentialite'
  | 'cgu'
  | 'mentions';

interface SeoMeta {
  title: string;
  description: string;
  canonicalHash?: string;
}

const SEO_MAP: Record<SiteRoute, SeoMeta> = {
  home: {
    title: 'Kami Wald — Applis indépendantes, gratuites et sans pub',
    description:
      'Découvrez les créations indépendantes de Kami Wald : WaldyBox (waldybox.fr), Le Vol vers Pluton (jeu jouable en ligne), Agouti, K1 Studio, Lugdunum et Arvor. 100 % gratuit, sans pub et sans traceur.',
  },
  waldy: {
    title: 'WaldyBox (waldybox.fr) par Kami Wald — Outils gratuits, trouvailles et jeux',
    description:
      'Des outils gratuits, des trouvailles originales et des jeux ! Découvrez WaldyBox (waldybox.fr), le répertoire indépendant en français créé par Kami Wald, 100 % gratuit et sans pub.',
    canonicalHash: '#waldybox',
  },
  'vol-vers-pluton': {
    title: 'Le Vol vers Pluton — Jeu d’arcade poétique 16-bit par Kami Wald',
    description:
      'Un jeu d’arcade poétique d’esquive et de collecte en pixel-art 16-bit, gratuit, sans pub et accessible, jouable directement dans le navigateur sur ordinateur, tablette et mobile.',
    canonicalHash: '#vol-vers-pluton',
  },
  agouti: {
    title: 'Agouti — Carnet de mes compagnons par Kami Wald (100 % hors ligne)',
    description:
      'Application gratuite et hors ligne dédiée au suivi quotidien, médical et d’urgence des chiens, chats et NAC (11 espèces), avec mode Consultation vétérinaire et fiches PDF prêtes à imprimer.',
    canonicalHash: '#agouti',
  },
  'k1-studio': {
    title: 'K1 Studio : Le looper créatif par Kami Wald — Studio musical 100 % hors ligne',
    description:
      'Un studio musical tout-en-un, accessible dès le début grâce au mode sans fausse note et complet pour les musiciens confirmés : looper 5 pistes, instruments, console d’effets et export WAV / MP3.',
    canonicalHash: '#k1-studio',
  },
  skouar: {
    title: 'Skouar par Kami Wald — Suite d’outils du quotidien hors ligne',
    description:
      'Écrire, organiser, créer et gérer le quotidien dans un logiciel 100 % gratuit, sans pub, sans compte, sans traceur et totalement utilisable hors ligne.',
    canonicalHash: '#skouar',
  },
  lugdunum: {
    title: 'Lugdunum — Les échos de Lyon | Jeu pixel-art par Kami Wald',
    description:
      'Un jeu d’aventure et d’enquête en pixel-art où les rues de Lyon s’ouvrent sur leur passé : explorez la ville avec votre compagnon animal et réveillez les souvenirs oubliés.',
    canonicalHash: '#lugdunum',
  },
  arvor: {
    title: 'Arvor : L’Archipel des Granits | Jeu d’exploration 3D par Kami Wald',
    description:
      'Un jeu d’exploration 3D en monde ouvert, sans combat, dans une Bretagne insulaire douce et lumineuse des années 80–90. En cours de création par Kami Wald (100 % gratuit et sans pub).',
    canonicalHash: '#arvor',
  },
  confidentialite: {
    title: 'Politique de confidentialité — Kami Wald, Agouti, K1 Studio & Skouar',
    description:
      'Politique de confidentialité zéro collecte de données du site Kami Wald et des applications Agouti, K1 Studio et Skouar : aucun compte, aucun traceur, aucune publicité.',
    canonicalHash: '#confidentialite',
  },
  cgu: {
    title: 'Conditions générales d’utilisation — Kami Wald',
    description:
      'Conditions générales d’utilisation des applications gratuites de Kami Wald (Agouti, K1 Studio, Skouar et autres créations).',
    canonicalHash: '#cgu',
  },
  mentions: {
    title: 'Mentions légales & Contact — Kami Wald',
    description:
      'Mentions légales, propriété intellectuelle et contact de Kami Wald, créatrice indépendante (contact@kamiwald.fr).',
    canonicalHash: '#mentions',
  },
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applySiteSeo(route: SiteRoute) {
  const meta = SEO_MAP[route];
  document.title = meta.title;

  const baseUrl = window.location.origin + window.location.pathname;
  const canonicalUrl = meta.canonicalHash ? `${baseUrl}${meta.canonicalHash}` : baseUrl;

  const ogImageUrl = 'https://kami-wald.github.io/og-kamiwald.png';
  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', 'Kami Wald');
  upsertMeta('property', 'og:locale', 'fr_FR');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImageUrl);
  upsertMeta('property', 'og:image:width', '1200');
  upsertMeta('property', 'og:image:height', '630');
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);

  // Structured data JSON-LD (Schema.org)
  const ldId = 'kamiwald-jsonld';
  let script = document.getElementById(ldId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = ldId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: 'Kami Wald — Créations indépendantes',
        url: baseUrl,
        inLanguage: 'fr-FR',
        description: SEO_MAP.home.description,
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
          jobTitle: 'Créatrice indépendante',
          email: 'mailto:contact@kamiwald.fr',
        },
      },
      {
        '@type': 'SoftwareApplication',
        name: 'Skouar',
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Windows, Android',
        inLanguage: 'fr-FR',
        description:
          'Suite personnelle d’outils du quotidien 100 % gratuite, sans publicité, sans création de compte, sans traceur et totalement utilisable hors ligne.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
      {
        '@type': 'VideoGame',
        name: 'Lugdunum — Les échos de Lyon',
        genre: ['Aventure', 'Enquête', 'Pixel-art'],
        inLanguage: 'fr-FR',
        description:
          'Un jeu d’aventure et d’enquête en pixel-art où les rues de Lyon s’ouvrent sur leur passé : explorez la ville avec votre compagnon animal et réveillez les souvenirs oubliés cachés dans ses murs.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
      },
      {
        '@type': 'WebSite',
        name: 'WaldyBox (waldybox.fr)',
        url: 'https://waldybox.fr/',
        inLanguage: 'fr-FR',
        description:
          'Des outils gratuits, des trouvailles originales et des jeux ! Une sélection indépendante en français par Kami Wald.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
      },
      {
        '@type': 'SoftwareApplication',
        name: 'Agouti — Carnet de mes compagnons',
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Windows, Linux, Android',
        inLanguage: 'fr-FR',
        description:
          'Application 100 % gratuite et hors ligne dédiée au suivi quotidien, médical et d’urgence des chiens, chats et NAC (11 espèces), avec génération locale de fiches PDF.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
      {
        '@type': 'SoftwareApplication',
        name: 'K1 Studio : Le looper créatif',
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Windows, Linux, Android',
        inLanguage: 'fr-FR',
        description:
          'Studio musical tout-en-un 100 % hors ligne avec looper 5 pistes, mode sans fausse note, instruments variés, console de mixage, platine DJ et export WAV / MP3.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
      {
        '@type': 'VideoGame',
        name: 'Arvor : L’Archipel des Granits',
        genre: ['Exploration 3D', 'Monde ouvert', 'Sans combat'],
        gamePlatform: 'Android',
        inLanguage: 'fr-FR',
        description:
          'Un jeu d’exploration 3D en monde ouvert, sans combat, dans une Bretagne insulaire douce et lumineuse des années 80–90.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
      {
        '@type': 'VideoGame',
        name: 'Le Vol vers Pluton',
        genre: ['Arcade', 'Poétique', 'Pixel-art'],
        gamePlatform: 'Web (ordinateur, tablette et mobile)',
        inLanguage: 'fr-FR',
        description:
          'Un jeu d’arcade poétique d’esquive et de collecte en pixel-art 16-bit autour des symboles geek et de la neuroatypie, 100 % gratuit, sans pub et sans compte.',
        author: {
          '@type': 'Person',
          name: 'Kami Wald',
        },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
        },
      },
    ],
  };

  script.textContent = JSON.stringify(structuredData);
}
