import { useEffect } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { useSuite } from './SuiteContext';

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Ouvrir la palette de commandes (partout dans Skouar)' },
  { keys: 'Échap', desc: 'Fermer la fenêtre, la palette ou le menu ouvert' },
  { keys: '↑ / ↓ + Entrée', desc: 'Naviguer et valider dans la palette de commandes' },
  { keys: 'Glisser-déposer', desc: 'Déposer un fichier sur le lanceur pour le router vers l’app adaptée' },
];

export function HelpModal() {
  const { helpOpen, setHelpOpen, openLegal } = useSuite();

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen, setHelpOpen]);

  if (!helpOpen) return null;

  const jumpToLegal = (tab: 'about' | 'privacy' | 'terms' | 'legal') => {
    setHelpOpen(false);
    openLegal(tab);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aide et raccourcis Skouar"
      onClick={() => setHelpOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-lg w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[var(--sk-accent)]" />
            <h2 className="text-sm font-semibold">Aide &amp; Raccourcis communs</h2>
          </div>
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            aria-label="Fermer l’aide"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="divide-y divide-[var(--sk-border)] border border-[var(--sk-border)] rounded-lg">
            {SHORTCUTS.map((item) => (
              <div key={item.keys} className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[var(--sk-muted)]">{item.desc}</span>
                <kbd className="text-[11px] font-mono-tabular font-medium px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] shrink-0">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>

          <div className="text-xs text-[var(--sk-muted)] leading-relaxed space-y-1">
            <p className="font-semibold text-[var(--sk-ink)]">Principes de la coque Skouar</p>
            <p>
              100 % gratuit, sans pub, sans compte, sans traceur et totalement utilisable hors
              ligne. Le rail de gauche reste identique dans chaque application.
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sk-muted)]">
            <span>© {new Date().getFullYear()} Kami Wald · Tous droits réservés</span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => jumpToLegal('privacy')}
                className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
              >
                Confidentialité
              </button>
              <button
                type="button"
                onClick={() => jumpToLegal('terms')}
                className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
              >
                CGU
              </button>
              <button
                type="button"
                onClick={() => jumpToLegal('legal')}
                className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
              >
                Mentions &amp; Contact
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
