import { useEffect, useRef, useState } from 'react';
import { Camera, PawPrint, Trash2, X } from 'lucide-react';
import {
  compressPetImage,
  createDefaultChecklist,
  formatPetAge,
  getDefaultWeightUnit,
  makeSuricateId,
} from './storage';
import {
  PET_SPECIES_LIST,
  type PetProfile,
  type PetSex,
  type PetSpecies,
} from './types';

interface PetProfileModalProps {
  open: boolean;
  pet: PetProfile | null;
  onClose: () => void;
  onSave: (pet: PetProfile) => void;
  onDelete?: (petId: string) => void;
}

export function PetProfileModal({
  open,
  pet,
  onClose,
  onSave,
  onDelete,
}: PetProfileModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<PetSpecies>('chat');
  const [breed, setBreed] = useState('');
  const [sex, setSex] = useState<PetSex>('unknown');
  const [neutered, setNeutered] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'g'>('kg');
  const [icadNumber, setIcadNumber] = useState('');
  const [insurance, setInsurance] = useState('');
  const [distinctiveMarks, setDistinctiveMarks] = useState('');
  const [temperament, setTemperament] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [vetName, setVetName] = useState('');
  const [vetPhone, setVetPhone] = useState('');
  const [vetAddress, setVetAddress] = useState('');
  const [emergencyVetPhone, setEmergencyVetPhone] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhotoError('');
    setConfirmDelete(false);
    if (pet) {
      setName(pet.name);
      setSpecies(pet.species);
      setBreed(pet.breed);
      setSex(pet.sex);
      setNeutered(pet.neutered);
      setBirthDate(pet.birthDate);
      setWeightUnit(pet.weightUnit);
      setIcadNumber(pet.icadNumber);
      setInsurance(pet.insurance);
      setDistinctiveMarks(pet.distinctiveMarks);
      setTemperament(pet.temperament);
      setPhotoDataUrl(pet.photoDataUrl);
      setVetName(pet.vetName);
      setVetPhone(pet.vetPhone);
      setVetAddress(pet.vetAddress);
      setEmergencyVetPhone(pet.emergencyVetPhone);
      setOwnerPhone(pet.ownerPhone);
    } else {
      setName('');
      setSpecies('chat');
      setBreed('');
      setSex('unknown');
      setNeutered(false);
      setBirthDate('');
      setWeightUnit('kg');
      setIcadNumber('');
      setInsurance('');
      setDistinctiveMarks('');
      setTemperament('');
      setPhotoDataUrl(undefined);
      setVetName('');
      setVetPhone('');
      setVetAddress('');
      setEmergencyVetPhone('');
      setOwnerPhone('');
    }
  }, [open, pet]);

  if (!open) return null;

  const handleSpeciesChange = (next: PetSpecies) => {
    setSpecies(next);
    if (!pet) {
      setWeightUnit(getDefaultWeightUnit(next));
    }
  };

  const handlePhotoPick = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    try {
      const dataUrl = await compressPetImage(file);
      setPhotoDataUrl(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erreur lors du chargement de la photo.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = Date.now();
    const base: PetProfile = pet
      ? {
          ...pet,
          name: name.trim(),
          species,
          breed: breed.trim(),
          sex,
          neutered,
          birthDate,
          weightUnit,
          icadNumber: icadNumber.trim(),
          insurance: insurance.trim(),
          distinctiveMarks: distinctiveMarks.trim(),
          temperament: temperament.trim(),
          photoDataUrl,
          vetName: vetName.trim(),
          vetPhone: vetPhone.trim(),
          vetAddress: vetAddress.trim(),
          emergencyVetPhone: emergencyVetPhone.trim(),
          ownerPhone: ownerPhone.trim(),
          updatedAt: now,
        }
      : {
          id: makeSuricateId('pet'),
          name: name.trim(),
          species,
          breed: breed.trim(),
          sex,
          neutered,
          birthDate,
          weightUnit,
          icadNumber: icadNumber.trim(),
          insurance: insurance.trim(),
          distinctiveMarks: distinctiveMarks.trim(),
          temperament: temperament.trim(),
          photoDataUrl,
          vetName: vetName.trim(),
          vetPhone: vetPhone.trim(),
          vetAddress: vetAddress.trim(),
          emergencyVetPhone: emergencyVetPhone.trim(),
          ownerPhone: ownerPhone.trim(),
          feeding: { brand: '', portions: '', schedule: '', waterNotes: '' },
          guidelines: [],
          foodMemo: { loves: [], moderation: [], treats: [], forbidden: [] },
          sittingNotes: {
            routine: '',
            hidingSpots: '',
            fears: '',
            litterOrWalks: '',
            extras: '',
          },
          weights: [],
          careEvents: [],
          observations: [],
          checklist: createDefaultChecklist(species),
          createdAt: now,
          updatedAt: now,
        };
    onSave(base);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[var(--sk-accent)]';
  const labelClass = 'block text-xs font-medium text-[var(--sk-muted)] mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={pet ? `Modifier ${pet.name}` : 'Ajouter un animal'}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-[var(--sk-surface)] border border-[var(--sk-border)] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sk-border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6B5494]/15 text-[#6B5494] flex items-center justify-center">
              <PawPrint className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-[var(--sk-ink)]">
              {pet ? `Modifier le profil · ${pet.name}` : 'Nouvel animal'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-6">
          {/* Photo + Identity */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="relative w-28 h-28 rounded-xl border border-dashed border-[var(--sk-border)] bg-[var(--sk-surface-muted)] overflow-hidden flex flex-col items-center justify-center text-[var(--sk-muted)] hover:border-[#6B5494] transition-colors cursor-pointer group"
              >
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt={name || 'Photo de l’animal'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <Camera className="w-5 h-5 mb-1" />
                    <span className="text-[11px] font-medium">Ajouter photo</span>
                  </>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePhotoPick(e.target.files?.[0])}
              />
              {photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(undefined)}
                  className="text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                >
                  Retirer la photo
                </button>
              )}
              {photoError && <p className="text-xs text-red-600 text-center max-w-[120px]">{photoError}</p>}
            </div>

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className={labelClass}>Nom de l’animal *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Noisette, Pixel, Moka..."
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Espèce *</label>
                <select
                  value={species}
                  onChange={(e) => handleSpeciesChange(e.target.value as PetSpecies)}
                  className={inputClass}
                >
                  {PET_SPECIES_LIST.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.singular}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Race / variété</label>
                <input
                  type="text"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  placeholder="Ex. Européen, Bélier nain, Péruvien..."
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>
                  Date de naissance{' '}
                  {birthDate ? (
                    <span className="text-[#6B5494]">({formatPetAge(birthDate)})</span>
                  ) : null}
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Unité de pesée</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['kg', 'g'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setWeightUnit(u)}
                      className={`py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        weightUnit === u
                          ? 'border-[#6B5494] bg-[#6B5494]/10 text-[#6B5494]'
                          : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      {u === 'kg' ? 'Kilogrammes (kg)' : 'Grammes (g)'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Sex, Neutered, I-CAD, Insurance */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[var(--sk-border)]">
            <div>
              <label className={labelClass}>Sexe</label>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as PetSex)}
                className={inputClass}
              >
                <option value="unknown">Non précisé</option>
                <option value="female">Femelle</option>
                <option value="male">Mâle</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-[var(--sk-ink)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={neutered}
                  onChange={(e) => setNeutered(e.target.checked)}
                  className="w-4 h-4 accent-[#6B5494] rounded"
                />
                Stérilisé(e) / castré(e)
              </label>
            </div>
            <div>
              <label className={labelClass}>N° identification (I-CAD / puce / tatouage)</label>
              <input
                type="text"
                value={icadNumber}
                onChange={(e) => setIcadNumber(e.target.value)}
                placeholder="Ex. 250268500..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass}>Signes distinctifs (utile si perdu)</label>
              <textarea
                rows={2}
                value={distinctiveMarks}
                onChange={(e) => setDistinctiveMarks(e.target.value)}
                placeholder="Couleur, taches, collier, cicatrice..."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Caractère / tempérament</label>
              <textarea
                rows={2}
                value={temperament}
                onChange={(e) => setTemperament(e.target.value)}
                placeholder="Sociable, craintif avec les inconnus, gourmand..."
                className={inputClass}
              />
            </div>
          </div>

          {/* Contacts & Vet */}
          <div className="pt-2 border-t border-[var(--sk-border)] space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
              Vétérinaire & contacts d’urgence
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass}>Votre téléphone (pour fiche de garde & affiche)</label>
                <input
                  type="tel"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  placeholder="06 ..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Mutuelle / assurance santé (optionnel)</label>
                <input
                  type="text"
                  value={insurance}
                  onChange={(e) => setInsurance(e.target.value)}
                  placeholder="Nom et n° de contrat"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Vétérinaire habituel / clinique</label>
                <input
                  type="text"
                  value={vetName}
                  onChange={(e) => setVetName(e.target.value)}
                  placeholder="Clinique vétérinaire..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Téléphone du vétérinaire</label>
                <input
                  type="tel"
                  value={vetPhone}
                  onChange={(e) => setVetPhone(e.target.value)}
                  placeholder="02 / 01 ..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Adresse de la clinique</label>
                <input
                  type="text"
                  value={vetAddress}
                  onChange={(e) => setVetAddress(e.target.value)}
                  placeholder="Rue, ville"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Téléphone urgences vétérinaires (24/7)</label>
                <input
                  type="tel"
                  value={emergencyVetPhone}
                  onChange={(e) => setEmergencyVetPhone(e.target.value)}
                  placeholder="Clinique de garde ou 3115"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--sk-border)]">
            <div>
              {pet && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-red-600 font-medium">Supprimer cette fiche ?</span>
                    <button
                      type="button"
                      onClick={() => onDelete(pet.id)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer ce profil
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 cursor-pointer"
              >
                {pet ? 'Enregistrer' : 'Créer le profil'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
