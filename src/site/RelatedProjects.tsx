import {
  ArrowRight,
  CheckCircle2,
  Disc3,
  Gamepad2,
  PawPrint,
  Rocket,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type { SiteRoute } from './seo';

type ProjectRoute =
  | 'waldy'
  | 'vol-vers-pluton'
  | 'agouti'
  | 'k1-studio'
  | 'lugdunum'
  | 'arvor'
  | 'skouar';

interface ProjectSummary {
  id: ProjectRoute;
  title: string;
  subtitle: string;
  status: string;
  statusBg: string;
  icon: LucideIcon;
}

const ALL_PROJECTS: ProjectSummary[] = [
  {
    id: 'waldy',
    title: 'WaldyBox',
    subtitle: 'Outils gratuits, trouvailles et jeux en français sur waldybox.fr.',
    status: 'En ligne',
    statusBg: 'bg-[#D4F755]',
    icon: CheckCircle2,
  },
  {
    id: 'vol-vers-pluton',
    title: 'Le Vol vers Pluton',
    subtitle: 'Jeu d’arcade poétique en pixel-art jouable directement ici.',
    status: 'Finalisé · Jouable',
    statusBg: 'bg-[#D4F755]',
    icon: Rocket,
  },
  {
    id: 'agouti',
    title: 'Agouti',
    subtitle: 'Carnet de suivi quotidien, médical et d’urgence pour chiens, chats et NAC.',
    status: 'En finalisation',
    statusBg: 'bg-[#FFD43B]',
    icon: PawPrint,
  },
  {
    id: 'k1-studio',
    title: 'K1 Studio',
    subtitle: 'Studio musical et looper 5 pistes hors ligne, accessible dès le début.',
    status: 'En finalisation',
    statusBg: 'bg-[#FFD43B]',
    icon: Disc3,
  },
  {
    id: 'lugdunum',
    title: 'Lugdunum',
    subtitle: 'Jeu d’aventure et d’enquête en pixel-art dans les rues de Lyon.',
    status: 'En cours',
    statusBg: 'bg-[#C4B5FD]',
    icon: Gamepad2,
  },
  {
    id: 'arvor',
    title: 'Arvor',
    subtitle: 'Exploration 3D sans combat dans une Bretagne insulaire des années 80–90.',
    status: 'En cours',
    statusBg: 'bg-[#C4B5FD]',
    icon: Gamepad2,
  },
  {
    id: 'skouar',
    title: 'Skouar',
    subtitle: 'Suite personnelle d’outils du quotidien 100 % hors ligne.',
    status: 'En développement',
    statusBg: 'bg-[#FAF9F5]',
    icon: WifiOff,
  },
];

interface RelatedProjectsProps {
  currentRoute: ProjectRoute;
  onNavigate: (route: SiteRoute) => void;
}

export function RelatedProjects({ currentRoute, onNavigate }: RelatedProjectsProps) {
  // Show 3 other creations, rotating cleanly around the current project while keeping WaldyBox easy to reach
  const others = ALL_PROJECTS.filter((p) => p.id !== currentRoute);
  const currentIdx = ALL_PROJECTS.findIndex((p) => p.id === currentRoute);
  const rotated = [
    ...others.slice(currentIdx % others.length),
    ...others.slice(0, currentIdx % others.length),
  ];
  // Prioritize non-Skouar cards unless we need to fill 3 items
  const prioritized = rotated.filter((p) => p.id !== 'skouar').slice(0, 3);

  return (
    <section aria-labelledby="related-projects-title" className="space-y-4 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2
          id="related-projects-title"
          className="text-xl sm:text-2xl font-black text-[var(--kw-ink)]"
          style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
        >
          Découvrir d’autres créations
        </h2>
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="text-xs font-extrabold text-[var(--kw-accent-text)] hover:underline underline-offset-4 cursor-pointer"
        >
          Tout voir à l’accueil →
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {prioritized.map((project) => {
          const Icon = project.icon;
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => onNavigate(project.id)}
              className="group text-left rounded-2xl border-[2.5px] border-[var(--kw-border)] bg-[var(--kw-surface)] p-5 shadow-[4px_4px_0_var(--kw-shadow)] hover:-translate-y-0.5 active:translate-y-0 transition-transform cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#111111] ${project.statusBg} px-2 py-0.5 text-[10.5px] font-extrabold text-[#111111]`}
                  style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
                >
                  <Icon className="w-3 h-3" aria-hidden="true" />
                  <span>{project.status}</span>
                </span>
                <h3
                  className="text-lg font-black text-[var(--kw-ink)] group-hover:text-[var(--kw-accent-text)] transition-colors"
                  style={{ fontFamily: "'Fredoka', system-ui, sans-serif" }}
                >
                  {project.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--kw-body)] leading-relaxed">
                  {project.subtitle}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--kw-ink)]">
                <span>Voir la fiche</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
