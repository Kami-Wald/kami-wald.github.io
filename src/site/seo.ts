// Dynamic SEO metadata & Schema.org JSON-LD manager for Kami Wald showcase site

export type SiteRoute =
  | 'home'
  | 'skouar'
  | 'lugdunum'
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
      'Découvrez les créations indépendantes de Kami Wald : Skouar, suite complète d’outils du quotidien hors ligne, et Lugdunum — Les échos de Lyon. 100 % gratuit, sans pub et sans traceur.',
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
  confidentialite: {
    title: 'Politique de confidentialité — Kami Wald & Skouar',
    description:
      'Politique de confidentialité zéro collecte de données du site Kami Wald et de la suite Skouar : aucun compte, aucun traceur, aucune publicité.',
    canonicalHash: '#confidentialite',
  },
  cgu: {
    title: 'Conditions générales d’utilisation — Kami Wald',
    description:
      'Conditions générales d’utilisation des applications gratuites de Kami Wald, y compris les précautions d’usage de Skouar.',
    canonicalHash: '#cgu',
  },
  mentions: {
    title: 'Mentions légales & Contact — Kami Wald',
    description:
      'Mentions légales, propriété intellectuelle et contact de Kami Wald, développeuse indépendante (contact@kamiwald.fr).',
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

  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', 'Kami Wald');
  upsertMeta('property', 'og:locale', 'fr_FR');
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);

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
          jobTitle: 'Développeuse indépendante',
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
    ],
  };

  script.textContent = JSON.stringify(structuredData);
}
