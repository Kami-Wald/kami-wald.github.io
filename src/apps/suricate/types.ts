export type SuricateSectionId = 'pets' | 'care' | 'sitting' | 'emergency';

export type PetSpecies =
  | 'chat'
  | 'chien'
  | 'lapin'
  | 'cochon_inde'
  | 'rat'
  | 'hamster'
  | 'oiseau'
  | 'tortue'
  | 'reptile'
  | 'cheval'
  | 'autre';

export const PET_SPECIES_LIST: Array<{
  id: PetSpecies;
  singular: string;
  plural: string;
  defaultWeightUnit: 'kg' | 'g';
}> = [
  { id: 'chat', singular: 'Chat', plural: 'Chats', defaultWeightUnit: 'kg' },
  { id: 'chien', singular: 'Chien', plural: 'Chiens', defaultWeightUnit: 'kg' },
  { id: 'lapin', singular: 'Lapin', plural: 'Lapins', defaultWeightUnit: 'g' },
  { id: 'cochon_inde', singular: 'Cochon d’Inde', plural: 'Cochons d’Inde', defaultWeightUnit: 'g' },
  { id: 'rat', singular: 'Rat', plural: 'Rats', defaultWeightUnit: 'g' },
  { id: 'hamster', singular: 'Hamster', plural: 'Hamsters', defaultWeightUnit: 'g' },
  { id: 'oiseau', singular: 'Oiseau', plural: 'Oiseaux', defaultWeightUnit: 'g' },
  { id: 'tortue', singular: 'Tortue', plural: 'Tortues', defaultWeightUnit: 'g' },
  { id: 'reptile', singular: 'Reptile', plural: 'Reptiles', defaultWeightUnit: 'g' },
  { id: 'cheval', singular: 'Cheval', plural: 'Chevaux', defaultWeightUnit: 'kg' },
  { id: 'autre', singular: 'Autre animal', plural: 'Autres animaux', defaultWeightUnit: 'g' },
];

export function getSpeciesLabel(species: PetSpecies, count = 1): string {
  const item = PET_SPECIES_LIST.find((s) => s.id === species) ?? PET_SPECIES_LIST[0];
  return count > 1 ? item.plural : item.singular;
}

export type PetSex = 'female' | 'male' | 'unknown';

export type CareEventType =
  | 'vaccine'
  | 'dewormer'
  | 'parasite'
  | 'vet'
  | 'grooming'
  | 'dental'
  | 'other';

export const CARE_EVENT_LABELS: Record<CareEventType, string> = {
  vaccine: 'Vaccin',
  dewormer: 'Vermifuge',
  parasite: 'Antiparasitaire',
  vet: 'Visite vétérinaire',
  grooming: 'Toilettage / Griffes',
  dental: 'Soins dentaires',
  other: 'Autre soin',
};

export interface PetCareEvent {
  id: string;
  date: string; // YYYY-MM-DD
  type: CareEventType;
  title: string;
  nextDueDate?: string; // YYYY-MM-DD
  vetOrPlace?: string;
  notes: string;
}

export interface PetWeightEntry {
  id: string;
  date: string; // YYYY-MM-DD
  /** Stored in the pet's weightUnit ('kg' or 'g') */
  value: number;
  note?: string;
}

export type ObservationCategory = 'behavior' | 'digestion' | 'appetite' | 'skin' | 'respiratory' | 'other';

export const OBSERVATION_CATEGORY_LABELS: Record<ObservationCategory, string> = {
  behavior: 'Comportement',
  digestion: 'Digestion / Transit',
  appetite: 'Appétit / Eau',
  skin: 'Peau / Pelage / Yeux',
  respiratory: 'Respiration',
  other: 'Autre',
};

export interface PetObservation {
  id: string;
  date: string; // YYYY-MM-DD
  category: ObservationCategory;
  title: string;
  details: string;
  photoDataUrl?: string;
}

export type FoodMemoCategory = 'loves' | 'moderation' | 'treats' | 'forbidden';

export const FOOD_MEMO_META: Record<
  FoodMemoCategory,
  { label: string; hint: string; accentClass: string }
> = {
  loves: {
    label: 'Adore / Autorisé',
    hint: 'Aliments appréciés au quotidien',
    accentClass: 'text-emerald-700 dark:text-emerald-400',
  },
  moderation: {
    label: 'Avec modération',
    hint: 'À donner occasionnellement ou en petite quantité',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  treats: {
    label: 'Friandises',
    hint: 'Récompenses et petits plaisirs',
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
  forbidden: {
    label: 'Interdit / Allergie / Toxique',
    hint: 'Remonte automatiquement en alerte dans la Fiche de garde',
    accentClass: 'text-red-700 dark:text-red-400',
  },
};

export interface PetChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface PetProfile {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  sex: PetSex;
  neutered: boolean;
  birthDate: string; // YYYY-MM-DD or ''
  weightUnit: 'kg' | 'g';
  icadNumber: string;
  insurance: string;
  distinctiveMarks: string;
  temperament: string;
  photoDataUrl?: string;
  vetName: string;
  vetPhone: string;
  vetAddress: string;
  emergencyVetPhone: string;
  ownerPhone: string;
  feeding: {
    brand: string;
    portions: string;
    schedule: string;
    waterNotes: string;
  };
  /** Consignes & réflexes importants (ex. filtrer l'eau, sortir la verdure du frigo...) */
  guidelines: string[];
  foodMemo: Record<FoodMemoCategory, string[]>;
  sittingNotes: {
    routine: string;
    hidingSpots: string;
    fears: string;
    litterOrWalks: string;
    extras: string;
  };
  weights: PetWeightEntry[];
  careEvents: PetCareEvent[];
  observations: PetObservation[];
  checklist: PetChecklistItem[];
  createdAt: number;
  updatedAt: number;
}

export type EmergencyKitPreset = 'classic' | 'atelier' | 'modern';
export type EmergencyKitFont = 'sans' | 'serif' | 'mono';
export type EmergencyKitLayout = 'banner' | 'sidebar' | 'framed';
export type EmergencyKitPicto = 'paw' | 'shield' | 'alert' | 'home' | 'none';

export interface EmergencySpeciesCount {
  species: PetSpecies;
  count: number;
}

export interface EmergencyKitConfig {
  preset: EmergencyKitPreset;
  accentColor: string;
  fontFamily: EmergencyKitFont;
  layout: EmergencyKitLayout;
  picto: EmergencyKitPicto;
  homeTitle: string;
  homeSubtitle: string;
  homeLocationNote: string;
  walletTitle: string;
  walletSubtitle: string;
  walletAddress: string;
  contact1Name: string;
  contact1Phone: string;
  contact1HasKeys: boolean;
  contact2Name: string;
  contact2Phone: string;
  contact2HasKeys: boolean;
  speciesCounts: EmergencySpeciesCount[];
}
