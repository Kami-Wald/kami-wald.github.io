import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, Trash2, X } from 'lucide-react';
import type { MargeSignatureSlot } from './types';

interface SignatureModalProps {
  open: boolean;
  signatures: MargeSignatureSlot[];
  onClose: () => void;
  onSaveSlot: (slot: MargeSignatureSlot) => Promise<void>;
  onDeleteSlot: (slotId: 'signature' | 'initials') => Promise<void>;
  onPlaceSignature: (slot: MargeSignatureSlot) => void;
}

const INK_COLORS = [
  { id: 'black', label: 'Encre noire', hex: '#14171A' },
  { id: 'blue', label: 'Bleu stylo', hex: '#1D4ED8' },
  { id: 'pine', label: 'Vert sapin', hex: '#176B5E' },
];

export function SignatureModal({
  open,
  signatures,
  onClose,
  onSaveSlot,
  onDeleteSlot,
  onPlaceSignature,
}: SignatureModalProps) {
  const [slotId, setSlotId] = useState<'signature' | 'initials'>('signature');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [hasStroke, setHasStroke] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const existingSlot = signatures.find((s) => s.id === slotId) ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  useEffect(() => {
    if (open) {
      clearCanvas();
    }
  }, [open, slotId]);

  if (!open) return null;

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getCoords(e);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleSaveAndPlace = async (placeImmediately: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const slot: MargeSignatureSlot = {
      id: slotId,
      label: slotId === 'signature' ? 'Signature' : 'Paraphe',
      dataUrl: canvas.toDataURL('image/png'),
      updatedAt: Date.now(),
    };
    await onSaveSlot(slot);
    if (placeImmediately) {
      onPlaceSignature(slot);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Signatures et paraphes"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-lg w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        <div className="px-5 h-14 border-b border-[var(--sk-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-[var(--sk-accent)]" />
            <h2 className="text-sm font-semibold">Signatures &amp; Paraphe</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Slot Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
            <button
              type="button"
              onClick={() => setSlotId('signature')}
              className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                slotId === 'signature'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold'
                  : 'text-[var(--sk-muted)]'
              }`}
            >
              Signature complète
            </button>
            <button
              type="button"
              onClick={() => setSlotId('initials')}
              className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                slotId === 'initials'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold'
                  : 'text-[var(--sk-muted)]'
              }`}
            >
              Paraphe
            </button>
          </div>

          {/* Saved preview if exists */}
          {existingSlot && (
            <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-28 rounded bg-white border border-black/10 p-1 flex items-center justify-center shrink-0">
                  <img
                    src={existingSlot.dataUrl}
                    alt={existingSlot.label}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="text-xs">
                  <p className="font-semibold">{existingSlot.label} enregistrée</p>
                  <p className="text-[var(--sk-muted)]">Réutilisable sur tous vos PDF</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onPlaceSignature(existingSlot);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
                >
                  Poser
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteSlot(existingSlot.id)}
                  aria-label="Supprimer cette signature"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Drawing Pad */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--sk-muted)]">
                {existingSlot ? 'Dessiner un nouveau tracé' : 'Dessinez au doigt, au stylet ou à la souris'}
              </span>
              <div className="flex items-center gap-2">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInkColor(c.hex)}
                    title={c.label}
                    aria-label={c.label}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                      inkColor === c.hex ? 'border-[var(--sk-accent)] scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="inline-flex items-center gap-1 text-[var(--sk-muted)] hover:text-[var(--sk-ink)] ml-1 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Effacer</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--sk-border-strong)] bg-white overflow-hidden touch-none">
              <canvas
                ref={canvasRef}
                width={520}
                height={180}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-44 cursor-crosshair block"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={!hasStroke}
              onClick={() => void handleSaveAndPlace(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Enregistrer et poser</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
