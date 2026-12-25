import { deleteRecord, getRecordsByApp, putRecord } from '../../core/storage';
import {
  getSpeciesLabel,
  PET_SPECIES_LIST,
  type EmergencyKitConfig,
  type EmergencySpeciesCount,
  type PetChecklistItem,
  type PetProfile,
  type PetSpecies,
} from './types';

const APP_ID = 'suricate' as const;

export function makeSuricateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultChecklist(species: PetSpecies): PetChecklistItem[] {
  const common = [
    'Carnet de santé / passeport',
    'Nourriture habituelle (en quantité suffisante)',
    'Gamelles / biberon / écuelle',
    'Friandises favorites',
    'Caisse ou sac de transport',
    'Numéro du vétérinaire + fiche de garde',
  ];
  const extrasBySpecies: Partial<Record<PetSpecies, string[]>> = {
    chat: ['Litière & pelle', 'Plaid ou coussin avec son odeur', 'Jouet préféré'],
    chien: ['Harnais / collier & laisse', 'Sacs à déjections', 'Panier ou tapis', 'Serviette pattes'],
    lapin: ['Foin en quantité', 'Verdure fraîche', 'Litière végétale', 'Tapis antidérapant'],
    cochon_inde: ['Foin en quantité', 'Légumes riches en vitamine C', 'Dodo / tunnel polaire', 'Litière'],
    rat: ['Hamac / sputnik', 'Litière dépoussiérée', 'Biberon de rechange'],
    hamster: ['Roue adaptée', 'Litière épaisse', 'Sable de bain'],
    oiseau: ['Perchoirs & jouets', 'Couverture de nuit pour la cage', 'Eau filtrée'],
    tortue: ['Lampe chauffante / UV si déplacement', 'Substrat adapté'],
    reptile: ['Thermostat / chauffage', 'Pulvérisateur eau', 'Cachette'],
  };

  const all = [...common, ...(extrasBySpecies[species] ?? ['Accessoires & doudou habituel'])];
  return all.map((label, i) => ({
    id: `chk-${i + 1}-${Date.now().toString(36)}`,
    label,
    checked: false,
  }));
}

export function createDefaultEmergencyKit(pets: PetProfile[]): EmergencyKitConfig {
  return {
    preset: 'atelier',
    accentColor: '#C2593F',
    fontFamily: 'serif',
    layout: 'framed',
    picto: 'paw',
    homeTitle: 'ANIMAUX DANS CE LOGEMENT',
    homeSubtitle: 'En cas d’urgence ou d’incendie, merci de les secourir.',
    homeLocationNote: 'Précisez si utile : ex. enclos dans le salon, chat souvent sous le lit.',
    walletTitle: 'J’AI DES ANIMAUX SEULS CHEZ MOI',
    walletSubtitle: 'S’il m’arrive un accident ou une hospitalisation, merci de prévenir :',
    walletAddress: '',
    contact1Name: '',
    contact1Phone: '',
    contact1HasKeys: true,
    contact2Name: '',
    contact2Phone: '',
    contact2HasKeys: false,
    speciesCounts: computeSpeciesCountsFromPets(pets),
  };
}

export function computeSpeciesCountsFromPets(pets: PetProfile[]): EmergencySpeciesCount[] {
  const map = new Map<PetSpecies, number>();
  for (const p of pets) {
    map.set(p.species, (map.get(p.species) ?? 0) + 1);
  }
  if (map.size === 0) {
    return [{ species: 'chat', count: 1 }];
  }
  return Array.from(map.entries()).map(([species, count]) => ({ species, count }));
}

export function formatSpeciesCountsSentence(counts: EmergencySpeciesCount[]): string {
  const valid = counts.filter((c) => c.count > 0);
  if (valid.length === 0) return 'Mes animaux de compagnie';
  const parts = valid.map(
    (c) => `${c.count} ${getSpeciesLabel(c.species, c.count).toLowerCase()}`,
  );
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

export function formatPetAge(birthDate: string): string {
  if (!birthDate) return 'Âge non renseigné';
  const birth = new Date(`${birthDate}T12:00:00`);
  if (Number.isNaN(birth.getTime())) return 'Âge non renseigné';
  const now = new Date();
  let months =
    (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) return 'À naître';
  if (months < 1) return 'Moins d’un mois';
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (years === 0) return `${remMonths} mois`;
  if (remMonths === 0) return `${years} an${years > 1 ? 's' : ''}`;
  return `${years} an${years > 1 ? 's' : ''} et ${remMonths} mois`;
}

export function formatPetWeight(value: number, unit: 'kg' | 'g'): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: unit === 'kg' ? 2 : 0,
  }).format(value);
  return `${formatted} ${unit}`;
}

export function createStarterPet(): PetProfile {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: 'pet-starter-1',
    name: 'Noisette (exemple)',
    species: 'lapin',
    breed: 'Lapin bélier nain',
    sex: 'female',
    neutered: true,
    birthDate: '2023-05-12',
    weightUnit: 'g',
    icadNumber: '',
    insurance: '',
    distinctiveMarks: 'Oreilles tombantes caramel, petite tache blanche sur le nez.',
    temperament: 'Curieuse et gourmande, un peu timide avec les inconnus au début.',
    vetName: 'Clinique vétérinaire NAC',
    vetPhone: '',
    vetAddress: '',
    emergencyVetPhone: '',
    ownerPhone: '',
    feeding: {
      brand: 'Foin de crau à volonté + granulés complets',
      portions: '25 g de granulés le matin + 120 g de verdure variée le soir',
      schedule: 'Matin (8 h) et Soir (19 h) · Foin renouvelé 2 fois par jour',
      waterNotes: 'Eau peu calcaire (filtrée ou Mont Roucous) dans une gamelle lourde',
    },
    guidelines: [
      'Penser à filtrer l’eau (ou utiliser de l’eau peu minéralisée) pour éviter le calcium.',
      'Sortir la verdure du frigo 15 min avant de la servir pour qu’elle ne soit pas glacée.',
      'Si elle refuse de manger ou ne fait plus de crottes pendant 8 h : appeler le vétérinaire rapidement.',
    ],
    foodMemo: {
      loves: ['Fenouil', 'Endive', 'Coriandre', 'Céleri branche'],
      moderation: ['Carotte', 'Persil', 'Pomme (petit morceau)'],
      treats: ['Brin de basilic', 'Flocon de pois'],
      forbidden: ['Avocat', 'Chocolat', 'Pain / biscuits', 'Laitue iceberg', 'Pomme de terre'],
    },
    sittingNotes: {
      routine: 'Sortie libre dans le salon 2 h le matin et le soir (câbles protégés).',
      hidingSpots: 'Sous le canapé ou dans son tunnel en osier.',
      fears: 'Aspirateur et bruits soudains.',
      litterOrWalks: 'Changer le bac à litière tous les 2 jours (granulés de bois).',
      extras: 'Aime bien qu’on s’assoie par terre calmement près d’elle.',
    },
    weights: [
      { id: 'w-1', date: '2026-09-15', value: 1420, note: 'Pesée mensuelle' },
      { id: 'w-2', date: '2026-11-01', value: 1450, note: 'Poids de forme' },
      { id: 'w-3', date: today, value: 1460, note: 'Très bon appétit' },
    ],
    careEvents: [
      {
        id: 'ce-1',
        date: '2026-05-10',
        type: 'vaccine',
        title: 'Vaccin Myxomatose + VHD',
        nextDueDate: '2027-05-10',
        vetOrPlace: 'Clinique NAC',
        notes: 'Rappel annuel.',
      },
    ],
    observations: [],
    checklist: createDefaultChecklist('lapin'),
    createdAt: now,
    updatedAt: now,
  };
}

export interface SuricateWorkspaceData {
  pets: PetProfile[];
  emergencyKit: EmergencyKitConfig;
}

export async function loadSuricateWorkspace(): Promise<SuricateWorkspaceData> {
  const records = await getRecordsByApp(APP_ID);
  const pets: PetProfile[] = [];
  let emergencyKit: EmergencyKitConfig | null = null;
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'pets') {
      pets.push(rec.data as PetProfile);
    } else if (rec.collection === 'emergency' && rec.id === 'kit') {
      emergencyKit = rec.data as EmergencyKitConfig;
    }
  }

  if (!initialized && pets.length === 0) {
    const starter = createStarterPet();
    await putRecord(APP_ID, 'pets', starter.id, starter);
    pets.push(starter);
    await putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() });
  }

  pets.sort((a, b) => a.createdAt - b.createdAt);

  if (!emergencyKit) {
    emergencyKit = createDefaultEmergencyKit(pets);
    await putRecord(APP_ID, 'emergency', 'kit', emergencyKit);
  }

  return { pets, emergencyKit };
}

export async function savePetProfile(pet: PetProfile): Promise<void> {
  await putRecord(APP_ID, 'pets', pet.id, pet);
}

export async function deletePetProfile(petId: string): Promise<void> {
  await deleteRecord(APP_ID, 'pets', petId);
}

export async function saveEmergencyKit(config: EmergencyKitConfig): Promise<void> {
  await putRecord(APP_ID, 'emergency', 'kit', config);
}

export function compressPetImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette photo.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format image non pris en charge.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const maxSide = 760;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function getDefaultWeightUnit(species: PetSpecies): 'kg' | 'g' {
  return PET_SPECIES_LIST.find((s) => s.id === species)?.defaultWeightUnit ?? 'kg';
}
