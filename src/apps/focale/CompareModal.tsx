import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Check,
  Columns2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { formatBytes, loadPhotoOriginalBlob } from './storage';
import type { FocalePhoto } from './types';

interface CompareModalProps {
  photos: FocalePhoto[];
  initialLeftId?: string;
  initialRightId?: string;
  onClose: () => void;
  onOpenRetouch: (photoId: string) => void;
  onDeletePhoto: (photo: FocalePhoto) => void;
}

export function CompareModal({
  photos,
  initialLeftId,
  initialRightId,
  onClose,
  onOpenRetouch,
  onDeletePhoto,
}: CompareModalProps) {
  const [leftId, setLeftId] = useState<string>(initialLeftId || photos[0]?.id || '');
  const [rightId, setRightId] = useState<string>(
    initialRightId || photos[1]?.id || photos[0]?.id || '',
  );
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [leftUrl, setLeftUrl] = useState<string>('');
  const [rightUrl, setRightUrl] = useState<string>('');

  const leftPhoto = photos.find((p) => p.id === leftId) ?? photos[0] ?? null;
  const rightPhoto = photos.find((p) => p.id === rightId) ?? photos[1] ?? photos[0] ?? null;

  // Load high-res object URLs for crisp synchronized zoom comparison
  useEffect(() => {
    if (!leftPhoto) return;
    let alive = true;
    let objUrl = '';
    void loadPhotoOriginalBlob(leftPhoto.blobId).then((blob) => {
      if (!alive || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setLeftUrl(objUrl);
    });
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [leftPhoto?.id, leftPhoto?.blobId]);

  useEffect(() => {
    if (!rightPhoto) return;
    let alive = true;
    let objUrl = '';
    void loadPhotoOriginalBlob(rightPhoto.blobId).then((blob) => {
      if (!alive || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setRightUrl(objUrl);
    });
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [rightPhoto?.id, rightPhoto?.blobId]);

  const handleMouseDown = (ev: ReactMouseEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    dragRef.current = {
      startX: ev.clientX,
      startY: ev.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    setDragging(true);
  };

  const handleMouseMove = (ev: ReactMouseEvent<HTMLDivElement>) => {
    if (!dragging || !dragRef.current) return;
    const d = dragRef.current;
    const maxShift = (zoom - 1) * 180;
    const nx = Math.max(-maxShift, Math.min(maxShift, d.panX + (ev.clientX - d.startX)));
    const ny = Math.max(-maxShift, Math.min(maxShift, d.panY + (ev.clientY - d.startY)));
    setPan({ x: nx, y: ny });
  };

  const handleMouseUp = () => {
    dragRef.current = null;
    setDragging(false);
  };

  const renderPane = (
    side: 'left' | 'right',
    photo: FocalePhoto | null,
    url: string,
    selectedId: string,
    onSelect: (id: string) => void,
  ) => {
    const confirming = photo !== null && confirmDeleteId === photo.id;
    return (
      <div className="flex flex-col gap-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            aria-label={side === 'left' ? 'Choisir photo A' : 'Choisir photo B'}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs font-medium text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
          >
            {photos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {photo && (
            <span className="text-[11px] font-mono text-[var(--sk-muted)] shrink-0 tabular-nums">
              {photo.width}×{photo.height} · {formatBytes(photo.fileSize)}
            </span>
          )}
        </div>

        <div
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className={`relative aspect-[4/3] rounded-xl border border-[var(--sk-border)] bg-[#141518] overflow-hidden flex items-center justify-center select-none ${
            zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
          }`}
        >
          {photo && (url || photo.thumbnailDataUrl) ? (
            <img
              src={url || photo.thumbnailDataUrl}
              alt={photo.name}
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
              className="w-full h-full object-contain transition-transform duration-75"
            />
          ) : (
            <span className="text-xs text-white/50">Aucune photo</span>
          )}
          <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold">
            {side === 'left' ? 'Photo A' : 'Photo B'}
          </span>
        </div>

        {photo && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenRetouch(photo.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Garder & retoucher</span>
            </button>

            {confirming ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                  Supprimer ?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDeletePhoto(photo);
                    setConfirmDeleteId(null);
                  }}
                  className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Oui
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-2 py-1 rounded border border-[var(--sk-border)] text-[11px] cursor-pointer"
                >
                  Non
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(photo.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:border-red-300 hover:text-red-600 text-xs font-medium text-[var(--sk-muted)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Écarter</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comparateur côte à côte"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-2xl p-4 md:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Columns2 className="w-4 h-4 text-[#4F5D95]" />
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
              Comparateur côte à côte (zoom synchronisé)
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--sk-muted)]">
              <ZoomIn className="w-3.5 h-3.5" />
              <input
                type="range"
                min={100}
                max={300}
                step={10}
                value={Math.round(zoom * 100)}
                onChange={(e) => {
                  const z = Number(e.target.value) / 100;
                  setZoom(z);
                  if (z <= 1) setPan({ x: 0, y: 0 });
                }}
                aria-label="Zoom synchronisé"
                className="w-28 accent-[#4F5D95] cursor-pointer"
              />
              <span className="font-mono text-[11px] w-10 tabular-nums text-[var(--sk-ink)]">
                {Math.round(zoom * 100)} %
              </span>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  title="Réinitialiser le zoom"
                  className="p-1 rounded-md border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le comparateur"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderPane('left', leftPhoto, leftUrl, leftPhoto?.id ?? '', setLeftId)}
          {renderPane('right', rightPhoto, rightUrl, rightPhoto?.id ?? '', setRightId)}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)] pt-1 border-t border-[var(--sk-border)]">
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              Zoomez puis glissez sur l’une des photos pour vérifier la netteté au même endroit sur les deux clichés.
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
