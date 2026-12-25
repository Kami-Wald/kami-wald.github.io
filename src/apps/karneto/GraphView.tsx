import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  FilePlus2,
  FileText,
  GitBranch,
  Link2,
  RotateCcw,
  Search,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { countPageWords, extractWikiLinks } from './storage';
import type { KarnetoPage } from './types';

interface GraphViewProps {
  pages: KarnetoPage[];
  activePageId: string | null;
  onOpenPage: (pageId: string) => void;
  onCreatePageFromTitle: (title: string) => void;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'wiki' | 'hierarchy';
}

interface NodePos {
  x: number;
  y: number;
}

type GraphFilter = 'all' | 'connected' | 'orphan';

const CANVAS_W = 860;
const CANVAS_H = 560;

/** Deterministic pseudo-random seed from string id */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic spring-repulsion relaxation so layout stays calm & stable */
function computeGraphLayout(
  pages: KarnetoPage[],
  edges: GraphEdge[],
): Record<string, NodePos> {
  const positions: Record<string, NodePos> = {};
  const count = pages.length;
  if (count === 0) return positions;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;
  const baseRadius = Math.min(CANVAS_W, CANVAS_H) * 0.34;

  // Initial placement on a deterministic golden-angle ring
  pages.forEach((p, idx) => {
    const h = hashString(p.id);
    const angle = (idx / Math.max(1, count)) * Math.PI * 2 + ((h % 100) / 100) * 0.18;
    const radius = count === 1 ? 0 : baseRadius * (0.68 + ((h % 37) / 37) * 0.44);
    positions[p.id] = {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
    };
  });

  if (count <= 1) return positions;

  const velocity: Record<string, NodePos> = {};
  for (const p of pages) {
    velocity[p.id] = { x: 0, y: 0 };
  }

  const iterations = 110;
  for (let step = 0; step < iterations; step += 1) {
    const cooling = 1 - step / iterations;

    // Pairwise repulsion
    for (let i = 0; i < count; i += 1) {
      const a = pages[i];
      const pa = positions[a.id];
      for (let j = i + 1; j < count; j += 1) {
        const b = pages[j];
        const pb = positions[b.id];
        let dx = pa.x - pb.x;
        let dy = pa.y - pb.y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        if (dist < 0.01) {
          dx = 1;
          dy = 0;
        }
        const repulse = 9500 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        velocity[a.id].x += fx;
        velocity[a.id].y += fy;
        velocity[b.id].x -= fx;
        velocity[b.id].y -= fy;
      }
    }

    // Spring attraction along edges
    for (const edge of edges) {
      const pa = positions[edge.source];
      const pb = positions[edge.target];
      if (!pa || !pb) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ideal = edge.kind === 'hierarchy' ? 120 : 155;
      const strength = edge.kind === 'wiki' ? 0.045 : 0.032;
      const force = (dist - ideal) * strength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      velocity[edge.source].x += fx;
      velocity[edge.source].y += fy;
      velocity[edge.target].x -= fx;
      velocity[edge.target].y -= fy;
    }

    // Gentle centering gravity & position update
    for (const p of pages) {
      const pos = positions[p.id];
      const vel = velocity[p.id];
      vel.x += (cx - pos.x) * 0.008;
      vel.y += (cy - pos.y) * 0.008;

      const damp = 0.72 * (0.45 + 0.55 * cooling);
      vel.x *= damp;
      vel.y *= damp;

      pos.x = Math.max(76, Math.min(CANVAS_W - 76, pos.x + vel.x));
      pos.y = Math.max(60, Math.min(CANVAS_H - 60, pos.y + vel.y));
    }
  }

  return positions;
}

export function GraphView({
  pages,
  activePageId,
  onOpenPage,
  onCreatePageFromTitle,
}: GraphViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<GraphFilter>('all');
  const [showHierarchy, setShowHierarchy] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(
    activePageId ?? pages[0]?.id ?? null,
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<NodePos>({ x: 0, y: 0 });
  const [dragOverrides, setDragOverrides] = useState<Record<string, NodePos>>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<
    | { mode: 'node'; id: string; moved: boolean; startClientX: number; startClientY: number }
    | { mode: 'pan'; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
    | null
  >(null);

  // Build lookup by lowercase title & all graph edges
  const { edges, degreeById, outgoingById, incomingById, unresolvedById } = useMemo(() => {
    const titleMap = new Map<string, KarnetoPage>();
    for (const p of pages) {
      const key = p.title.trim().toLowerCase();
      if (key) titleMap.set(key, p);
    }

    const allEdges: GraphEdge[] = [];
    const seenEdge = new Set<string>();
    const outgoing: Record<string, KarnetoPage[]> = {};
    const incoming: Record<string, KarnetoPage[]> = {};
    const unresolved: Record<string, string[]> = {};
    const deg: Record<string, number> = {};

    for (const p of pages) {
      outgoing[p.id] = [];
      incoming[p.id] = [];
      unresolved[p.id] = [];
      deg[p.id] = 0;
    }

    // Wiki links
    for (const p of pages) {
      const rawLinks = extractWikiLinks(p);
      for (const linkTitle of rawLinks) {
        const target = titleMap.get(linkTitle.trim().toLowerCase());
        if (target && target.id !== p.id) {
          outgoing[p.id].push(target);
          incoming[target.id].push(p);
          const edgeKey = `wiki:${p.id}->${target.id}`;
          if (!seenEdge.has(edgeKey)) {
            seenEdge.add(edgeKey);
            allEdges.push({
              id: edgeKey,
              source: p.id,
              target: target.id,
              kind: 'wiki',
            });
            deg[p.id] += 1;
            deg[target.id] += 1;
          }
        } else if (!target) {
          unresolved[p.id].push(linkTitle);
        }
      }
    }

    // Parent -> child hierarchy links
    for (const p of pages) {
      if (p.parentId && pages.some((parent) => parent.id === p.parentId)) {
        const edgeKey = `hier:${p.parentId}->${p.id}`;
        if (!seenEdge.has(edgeKey)) {
          seenEdge.add(edgeKey);
          allEdges.push({
            id: edgeKey,
            source: p.parentId,
            target: p.id,
            kind: 'hierarchy',
          });
          deg[p.parentId] += 1;
          deg[p.id] += 1;
        }
      }
    }

    return {
      edges: allEdges,
      degreeById: deg,
      outgoingById: outgoing,
      incomingById: incoming,
      unresolvedById: unresolved,
    };
  }, [pages]);

  // Visible edges according to hierarchy toggle
  const activeEdges = useMemo(
    () => edges.filter((e) => showHierarchy || e.kind === 'wiki'),
    [edges, showHierarchy],
  );

  // Visible degree based on activeEdges
  const visibleDegree = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of pages) map[p.id] = 0;
    for (const e of activeEdges) {
      map[e.source] = (map[e.source] ?? 0) + 1;
      map[e.target] = (map[e.target] ?? 0) + 1;
    }
    return map;
  }, [pages, activeEdges]);

  const basePositions = useMemo(() => computeGraphLayout(pages, edges), [pages, edges]);

  const positions = useMemo(() => {
    const merged: Record<string, NodePos> = {};
    for (const p of pages) {
      merged[p.id] = dragOverrides[p.id] ?? basePositions[p.id] ?? { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    }
    return merged;
  }, [pages, basePositions, dragOverrides]);

  const visiblePages = useMemo(() => {
    return pages.filter((p) => {
      const d = visibleDegree[p.id] ?? 0;
      if (filter === 'connected') return d > 0;
      if (filter === 'orphan') return d === 0;
      return true;
    });
  }, [pages, visibleDegree, filter]);

  const visiblePageIdSet = useMemo(() => new Set(visiblePages.map((p) => p.id)), [visiblePages]);

  const visibleEdges = useMemo(
    () =>
      activeEdges.filter(
        (e) => visiblePageIdSet.has(e.source) && visiblePageIdSet.has(e.target),
      ),
    [activeEdges, visiblePageIdSet],
  );

  // Ensure selectedId points to a valid page
  const resolvedSelectedId = useMemo(() => {
    if (selectedId && pages.some((p) => p.id === selectedId)) return selectedId;
    if (activePageId && pages.some((p) => p.id === activePageId)) return activePageId;
    return pages[0]?.id ?? null;
  }, [selectedId, activePageId, pages]);

  const focusNodeId = hoveredId ?? resolvedSelectedId;

  // Neighborhood of hovered/selected node
  const neighborSet = useMemo(() => {
    const set = new Set<string>();
    if (!focusNodeId) return set;
    set.add(focusNodeId);
    for (const e of visibleEdges) {
      if (e.source === focusNodeId) set.add(e.target);
      if (e.target === focusNodeId) set.add(e.source);
    }
    return set;
  }, [focusNodeId, visibleEdges]);

  const normalizedSearch = search.trim().toLowerCase();

  const matchesSearch = (p: KarnetoPage): boolean => {
    if (!normalizedSearch) return true;
    return (
      p.title.toLowerCase().includes(normalizedSearch) ||
      p.tags.some((t) => t.toLowerCase().includes(normalizedSearch))
    );
  };

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === resolvedSelectedId) ?? null,
    [pages, resolvedSelectedId],
  );

  const childPagesOfSelected = useMemo(
    () => (selectedPage ? pages.filter((p) => p.parentId === selectedPage.id) : []),
    [pages, selectedPage],
  );

  const topConnected = useMemo(() => {
    return [...pages]
      .sort((a, b) => (degreeById[b.id] ?? 0) - (degreeById[a.id] ?? 0))
      .slice(0, 5);
  }, [pages, degreeById]);

  const orphanPages = useMemo(
    () => pages.filter((p) => (visibleDegree[p.id] ?? 0) === 0),
    [pages, visibleDegree],
  );

  const wikiEdgeCount = useMemo(() => edges.filter((e) => e.kind === 'wiki').length, [edges]);

  // Convert client pointer to SVG world coordinates
  const clientToWorld = (clientX: number, clientY: number): NodePos => {
    const svg = svgRef.current;
    if (!svg) return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    const rect = svg.getBoundingClientRect();
    const scaleX = CANVAS_W / Math.max(1, rect.width);
    const scaleY = CANVAS_H / Math.max(1, rect.height);
    const viewX = (clientX - rect.left) * scaleX;
    const viewY = (clientY - rect.top) * scaleY;
    // Invert the zoom/pan transform centered on (CANVAS_W/2, CANVAS_H/2)
    const worldX = (viewX - CANVAS_W / 2 - pan.x) / zoom + CANVAS_W / 2;
    const worldY = (viewY - CANVAS_H / 2 - pan.y) / zoom + CANVAS_H / 2;
    return { x: worldX, y: worldY };
  };

  const handleNodePointerDown = (e: React.PointerEvent, pageId: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'node',
      id: pageId,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
    };
  };

  const handleBgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = e.clientX - st.startClientX;
    const dy = e.clientY - st.startClientY;

    if (st.mode === 'node') {
      if (Math.hypot(dx, dy) > 3) {
        st.moved = true;
      }
      if (st.moved) {
        const pt = clientToWorld(e.clientX, e.clientY);
        setDragOverrides((prev) => ({
          ...prev,
          [st.id]: {
            x: Math.max(40, Math.min(CANVAS_W - 40, pt.x)),
            y: Math.max(36, Math.min(CANVAS_H - 36, pt.y)),
          },
        }));
      }
    } else if (st.mode === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = CANVAS_W / Math.max(1, rect.width);
      const scaleY = CANVAS_H / Math.max(1, rect.height);
      setPan({
        x: st.startPanX + dx * scaleX,
        y: st.startPanY + dy * scaleY,
      });
    }
  };

  const handleSvgPointerUp = () => {
    const st = dragStateRef.current;
    if (st && st.mode === 'node' && !st.moved) {
      setSelectedId(st.id);
    }
    dragStateRef.current = null;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOverrides({});
  };

  if (pages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center px-6">
        <Share2 className="w-8 h-8 text-[var(--sk-muted)] mb-3" />
        <p className="text-sm font-medium text-[var(--sk-ink)]">
          Aucune page active à cartographier
        </p>
        <p className="text-xs text-[var(--sk-muted)] mt-1 max-w-sm">
          Crée quelques pages et relie-les avec la syntaxe [[Nom de page]] pour voir ton graphe de
          connaissances apparaître ici.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-[540px] gap-4">
      {/* Left: Interactive Graph Canvas */}
      <div className="flex-1 flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden min-h-[440px]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--sk-border)] bg-[var(--sk-surface-muted)]/40">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer un nœud…"
                className="pl-8 pr-3 py-1.5 w-44 sm:w-52 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[#176B5E]"
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-0.5 text-[11px]">
              {(
                [
                  { id: 'all', label: `Toutes (${pages.length})` },
                  { id: 'connected', label: 'Reliées' },
                  { id: 'orphan', label: `Orphelines (${orphanPages.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#176B5E] text-white font-medium'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowHierarchy((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                showHierarchy
                  ? 'border-[#176B5E]/40 bg-[#176B5E]/10 text-[#115248] dark:text-[#6fd4c3] font-medium'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
              title="Afficher ou masquer les liens parent → sous-page"
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Hiérarchie</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
              aria-label="Dézoomer"
              className="p-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] tabular-nums text-[var(--sk-muted)] w-11 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoomer"
              className="p-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Recentrer le graphe"
              title="Recentrer et réinitialiser les positions"
              className="p-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer ml-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* SVG Viewport */}
        <div className="relative flex-1 bg-[var(--sk-bg)]/45 select-none overflow-hidden min-h-[380px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={handleBgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
          >
            <defs>
              <pattern
                id="karneto-graph-dots"
                width="26"
                height="26"
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx="1"
                  cy="1"
                  r="1"
                  fill="currentColor"
                  className="text-[var(--sk-border-strong)]"
                  opacity="0.45"
                />
              </pattern>
              <marker
                id="karneto-arrow-wiki"
                viewBox="0 0 10 10"
                refX="18"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#176B5E" />
              </marker>
            </defs>

            <rect width={CANVAS_W} height={CANVAS_H} fill="url(#karneto-graph-dots)" />

            <g
              transform={`translate(${CANVAS_W / 2 + pan.x}, ${CANVAS_H / 2 + pan.y}) scale(${zoom}) translate(${-CANVAS_W / 2}, ${-CANVAS_H / 2})`}
            >
              {/* Edges */}
              {visibleEdges.map((edge) => {
                const a = positions[edge.source];
                const b = positions[edge.target];
                if (!a || !b) return null;

                const isHighlighted =
                  focusNodeId !== null &&
                  (edge.source === focusNodeId || edge.target === focusNodeId);
                const dimmed = focusNodeId !== null && !isHighlighted;

                if (edge.kind === 'wiki') {
                  return (
                    <line
                      key={edge.id}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#176B5E"
                      strokeWidth={isHighlighted ? 2.2 : 1.4}
                      strokeOpacity={dimmed ? 0.16 : isHighlighted ? 0.92 : 0.55}
                      markerEnd="url(#karneto-arrow-wiki)"
                    />
                  );
                }

                return (
                  <line
                    key={edge.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="currentColor"
                    className="text-[var(--sk-muted)]"
                    strokeWidth={isHighlighted ? 1.6 : 1.1}
                    strokeDasharray="4 4"
                    strokeOpacity={dimmed ? 0.12 : isHighlighted ? 0.72 : 0.36}
                  />
                );
              })}

              {/* Nodes */}
              {visiblePages.map((page) => {
                const pos = positions[page.id];
                if (!pos) return null;
                const deg = visibleDegree[page.id] ?? 0;
                const radius = Math.min(20, 9 + deg * 2.2);
                const isSelected = page.id === resolvedSelectedId;
                const isHovered = page.id === hoveredId;
                const isNeighbor = neighborSet.has(page.id);
                const searchHit = matchesSearch(page);
                const dimmed =
                  (normalizedSearch.length > 0 && !searchHit) ||
                  (focusNodeId !== null && !isNeighbor);

                const shortLabel =
                  page.title.length > 26 ? `${page.title.slice(0, 24)}…` : page.title || 'Sans titre';

                return (
                  <g
                    key={page.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    className="cursor-pointer"
                    opacity={dimmed ? 0.25 : 1}
                    onPointerDown={(e) => handleNodePointerDown(e, page.id)}
                    onMouseEnter={() => setHoveredId(page.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onDoubleClick={() => onOpenPage(page.id)}
                  >
                    {(isSelected || isHovered) && (
                      <circle
                        r={radius + 6}
                        fill="#176B5E"
                        fillOpacity={isSelected ? 0.18 : 0.11}
                        stroke="#176B5E"
                        strokeWidth={isSelected ? 1.5 : 1}
                        strokeOpacity={0.55}
                      />
                    )}
                    <circle
                      r={radius}
                      fill={isSelected ? '#176B5E' : deg > 0 ? '#1f7d6e' : 'var(--sk-surface)'}
                      stroke={isSelected || deg > 0 ? '#176B5E' : 'var(--sk-border-strong)'}
                      strokeWidth={isSelected ? 2.5 : 1.8}
                    />
                    {page.favorite && (
                      <circle r={3} cx={radius * 0.72} cy={-radius * 0.72} fill="#C88A2E" />
                    )}
                    <text
                      y={radius + 15}
                      textAnchor="middle"
                      className="text-[11px] font-medium fill-[var(--sk-ink)] pointer-events-none"
                      style={{ fontWeight: isSelected || isHovered ? 600 : 500 }}
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Subtle legend bottom-left */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-[var(--sk-surface)]/92 border border-[var(--sk-border)] text-[11px] text-[var(--sk-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 h-0.5 bg-[#176B5E]" />
              Lien [[interne]] ({wikiEdgeCount})
            </span>
            {showHierarchy && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t border-dashed border-[var(--sk-muted)]" />
                Parent → sous-page
              </span>
            )}
            <span className="hidden sm:inline">Double-clic pour ouvrir · Glisser pour déplacer</span>
          </div>
        </div>
      </div>

      {/* Right: Connection Inspector */}
      <aside className="w-full lg:w-80 xl:w-88 shrink-0 flex flex-col gap-3">
        {selectedPage ? (
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 flex flex-col gap-3.5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--sk-muted)]">
                Page sélectionnée
              </p>
              <h3 className="text-base font-semibold text-[var(--sk-ink)] mt-0.5 leading-snug">
                {selectedPage.title || 'Page sans titre'}
              </h3>
              {selectedPage.subtitle && (
                <p className="text-xs text-[var(--sk-muted)] mt-1 leading-relaxed">
                  {selectedPage.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--sk-muted)] mt-2 tabular-nums">
                <span>{countPageWords(selectedPage)} mots</span>
                <span>·</span>
                <span>{outgoingById[selectedPage.id]?.length ?? 0} sortants</span>
                <span>·</span>
                <span>{incomingById[selectedPage.id]?.length ?? 0} entrants</span>
              </div>
              {selectedPage.tags.length > 0 && (
                <p className="text-[11px] text-[var(--sk-muted)] mt-1.5">
                  {selectedPage.tags.map((t) => `#${t}`).join('  ')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenPage(selectedPage.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <span>Ouvrir dans l’éditeur</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>

            {/* Outgoing [[wiki-links]] */}
            <div className="pt-2 border-t border-[var(--sk-border)]">
              <p className="text-[11px] font-semibold text-[var(--sk-ink)] flex items-center gap-1.5 mb-2">
                <Link2 className="w-3.5 h-3.5 text-[#176B5E]" />
                <span>Liens sortants</span>
              </p>
              {(outgoingById[selectedPage.id]?.length ?? 0) === 0 &&
              (unresolvedById[selectedPage.id]?.length ?? 0) === 0 ? (
                <p className="text-xs text-[var(--sk-muted)]">
                  Aucun lien [[...]] dans cette page.
                </p>
              ) : (
                <ul className="space-y-1">
                  {outgoingById[selectedPage.id]?.map((target) => (
                    <li key={target.id} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(target.id)}
                        className="text-xs text-[var(--sk-ink)] hover:text-[#176B5E] truncate text-left cursor-pointer"
                      >
                        {target.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPage(target.id)}
                        className="text-[11px] text-[var(--sk-muted)] hover:text-[#176B5E] shrink-0 cursor-pointer"
                      >
                        Ouvrir
                      </button>
                    </li>
                  ))}
                  {unresolvedById[selectedPage.id]?.map((missing) => (
                    <li key={missing} className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--sk-muted)] italic truncate">
                        [[{missing}]]
                      </span>
                      <button
                        type="button"
                        onClick={() => onCreatePageFromTitle(missing)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#176B5E] hover:underline shrink-0 cursor-pointer"
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>Créer</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Incoming Backlinks */}
            <div className="pt-2 border-t border-[var(--sk-border)]">
              <p className="text-[11px] font-semibold text-[var(--sk-ink)] flex items-center gap-1.5 mb-2">
                <Share2 className="w-3.5 h-3.5 text-[#176B5E]" />
                <span>Liens entrants (rétroliens)</span>
              </p>
              {(incomingById[selectedPage.id]?.length ?? 0) === 0 ? (
                <p className="text-xs text-[var(--sk-muted)]">
                  Aucune autre page ne cite encore celle-ci.
                </p>
              ) : (
                <ul className="space-y-1">
                  {incomingById[selectedPage.id]?.map((src) => (
                    <li key={src.id} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(src.id)}
                        className="text-xs text-[var(--sk-ink)] hover:text-[#176B5E] truncate text-left cursor-pointer"
                      >
                        {src.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPage(src.id)}
                        className="text-[11px] text-[var(--sk-muted)] hover:text-[#176B5E] shrink-0 cursor-pointer"
                      >
                        Ouvrir
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Direct child pages */}
            {childPagesOfSelected.length > 0 && (
              <div className="pt-2 border-t border-[var(--sk-border)]">
                <p className="text-[11px] font-semibold text-[var(--sk-ink)] flex items-center gap-1.5 mb-2">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                  <span>Sous-pages ({childPagesOfSelected.length})</span>
                </p>
                <ul className="space-y-1">
                  {childPagesOfSelected.map((child) => (
                    <li key={child.id} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(child.id)}
                        className="text-xs text-[var(--sk-ink)] hover:text-[#176B5E] truncate text-left cursor-pointer"
                      >
                        {child.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPage(child.id)}
                        className="text-[11px] text-[var(--sk-muted)] hover:text-[#176B5E] shrink-0 cursor-pointer"
                      >
                        Ouvrir
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}

        {/* Hubs & Orphans quick overview */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-3">
          <div>
            <p className="text-[11px] font-semibold text-[var(--sk-ink)] mb-1.5">
              Pages les plus connectées
            </p>
            <ul className="space-y-1">
              {topConnected.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex items-center gap-1.5 truncate text-left cursor-pointer ${
                      p.id === resolvedSelectedId
                        ? 'text-[#176B5E] font-medium'
                        : 'text-[var(--sk-ink)] hover:text-[#176B5E]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
                    <span className="truncate">{p.title}</span>
                  </button>
                  <span className="text-[11px] tabular-nums text-[var(--sk-muted)] shrink-0">
                    {degreeById[p.id] ?? 0} lien{(degreeById[p.id] ?? 0) > 1 ? 's' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {orphanPages.length > 0 && (
            <div className="pt-2.5 border-t border-[var(--sk-border)]">
              <p className="text-[11px] font-semibold text-[var(--sk-ink)] mb-1.5">
                Pages isolées ({orphanPages.length})
              </p>
              <ul className="space-y-1">
                {orphanPages.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] truncate text-left cursor-pointer"
                    >
                      {p.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPage(p.id)}
                      className="text-[11px] text-[#176B5E] hover:underline shrink-0 cursor-pointer"
                    >
                      Relier
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
