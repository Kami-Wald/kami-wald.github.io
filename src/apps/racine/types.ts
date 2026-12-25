export type RacineSectionId =
  | 'journal'
  | 'treatments'
  | 'trends'
  | 'dossier'
  | 'appointments'
  | 'emergency';

export type VitalType =
  | 'blood_pressure'
  | 'weight'
  | 'temperature'
  | 'glycemia'
  | 'heart_rate'
  | 'custom';

export type IntakeSlot = 'morning' | 'noon' | 'evening' | 'night' | 'as_needed';

export type FlowLevel = 'spotting' | 'light' | 'medium' | 'heavy';

export type DocumentCategory =
  | 'prescription'
  | 'lab'
  | 'imaging'
  | 'report'
  | 'admin'
  | 'other';

export interface RacineModules {
  bloodPressure: boolean;
  weight: boolean;
  temperature: boolean;
  glycemia: boolean;
  cycle: boolean;
  labResults: boolean;
  vaccines: boolean;
}

export interface SymptomLog {
  id: string;
  name: string;
  intensity: 1 | 2 | 3 | 4 | 5;
  zone?: string;
  note?: string;
}

export interface DailyEntry {
  id: string;
  date: string; // YYYY-MM-DD
  energy: 1 | 2 | 3 | 4 | 5;
  mood: 1 | 2 | 3 | 4 | 5;
  sleepQuality: 1 | 2 | 3 | 4 | 5;
  sleepHours: number; // e.g. 7.5
  factors: string[];
  symptoms: SymptomLog[];
  flow?: FlowLevel; // used when cycle module is enabled
  note: string;
  updatedAt: string;
}

export interface TreatmentItem {
  id: string;
  name: string;
  dosage: string;
  slots: IntakeSlot[];
  frequency: string;
  startDate: string;
  renewalDate?: string;
  stockDaysLeft?: number;
  prescriber?: string;
  sideEffects?: string;
  notes?: string;
  active: boolean;
  vital?: boolean; // highlighted on ICE card
}

export interface VitalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  type: VitalType;
  customLabel?: string;
  value: number; // systolic for blood_pressure
  secondaryValue?: number; // diastolic for blood_pressure
  pulse?: number; // bpm alongside blood_pressure
  unit: string;
  note?: string;
}

export interface LabMarkerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  marker: string;
  value: number;
  unit: string;
  refMin?: number;
  refMax?: number;
  labName?: string;
  note?: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  date: string; // YYYY-MM-DD
  tags: string[];
  note?: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl: string; // local data URL stored in IndexedDB
  createdAt: string;
}

export interface VaccineEntry {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  nextDueDate?: string; // YYYY-MM-DD
  batch?: string;
  note?: string;
}

export interface PreventionReminder {
  id: string;
  title: string;
  intervalMonths: number;
  lastDoneDate?: string; // YYYY-MM-DD
  nextDueDate?: string; // YYYY-MM-DD
  practitioner?: string;
  note?: string;
}

export interface AppointmentQuestion {
  id: string;
  text: string;
  asked: boolean;
}

export interface AppointmentEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  practitioner: string;
  specialty: string;
  location?: string;
  phone?: string;
  reason: string;
  questions: AppointmentQuestion[];
  summaryAfter?: string;
  completed: boolean;
}

export interface IceContact {
  name: string;
  relation: string;
  phone: string;
}

export interface EmergencyInfo {
  fullName: string;
  birthDate: string;
  bloodGroup: string;
  allergies: string;
  conditions: string;
  vitalTreatmentsNote: string;
  primaryDoctor: string;
  primaryDoctorPhone: string;
  icePrimary: IceContact;
  iceSecondary: IceContact;
  socialSecurityNumber: string;
  mutuelleName: string;
  mutuelleNumber: string;
  organDonorNote: string;
  extraNotes: string;
}

export interface RacineProfile {
  id: string;
  name: string;
  relation: string; // ex. 'Personnel', 'Enfant', 'Parent'
  color: string;
  modules: RacineModules;
  customFactors: string[];
  customSymptoms: string[];
  entries: DailyEntry[];
  treatments: TreatmentItem[];
  /** Key: `${date}|${treatmentId}|${slot}` -> true */
  adherence: Record<string, boolean>;
  vitals: VitalEntry[];
  labResults: LabMarkerEntry[];
  documents: VaultDocument[];
  vaccines: VaccineEntry[];
  prevention: PreventionReminder[];
  appointments: AppointmentEntry[];
  emergency: EmergencyInfo;
  updatedAt: string;
}

export interface RacineStore {
  profiles: RacineProfile[];
  activeProfileId: string;
}

export interface CorrelationInsight {
  symptom: string;
  factor: string;
  daysWithFactor: number;
  symptomOnFactorDays: number;
  rateWithFactor: number; // 0..100
  rateWithoutFactor: number; // 0..100
  deltaPercent: number;
  avgIntensityWithFactor: number;
}

export interface CycleSummary {
  cycleStarts: string[];
  averageCycleLength: number | null;
  lastPeriodStart: string | null;
  nextEstimatedStart: string | null;
  dayOfCycle: number | null;
  phaseLabel: string | null;
}

export const DEFAULT_MODULES: RacineModules = {
  bloodPressure: true,
  weight: true,
  temperature: true,
  glycemia: false,
  cycle: false,
  labResults: true,
  vaccines: true,
};

export const PROFILE_COLORS = [
  '#4F7E68',
  '#3B6E8C',
  '#8C624A',
  '#6E5A8F',
  '#A65D57',
  '#6C7A3D',
];

export const DEFAULT_FACTORS = [
  'Stress élevé',
  'Sport / Marche',
  'Bien hydraté',
  'Caféine tardive',
  'Écran tardif',
  'Repas lourd',
  'Temps humide',
  'Journée chargée',
  'Repos / Sieste',
  'Alcool',
];

export const DEFAULT_SYMPTOMS = [
  'Migraine / Mal de tête',
  'Fatigue marquée',
  'Douleur nuque / dos',
  'Troubles digestifs',
  'Tension / Anxiété',
  'Réveil nocturne',
  'Douleurs articulaires',
  'Allergie / Nez pris',
  'Vertiges',
];

export const INTAKE_SLOT_LABELS: Record<IntakeSlot, string> = {
  morning: 'Matin',
  noon: 'Midi',
  evening: 'Soir',
  night: 'Coucher',
  as_needed: 'Au besoin',
};

export const FLOW_LABELS: Record<FlowLevel, string> = {
  spotting: 'Spotting',
  light: 'Léger',
  medium: 'Moyen',
  heavy: 'Abondant',
};

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  prescription: 'Ordonnance',
  lab: 'Prise de sang / Labo',
  imaging: 'Imagerie / Radio',
  report: 'Compte-rendu',
  admin: 'Mutuelle / Admin',
  other: 'Autre document',
};

export const VITAL_LABELS: Record<VitalType, { label: string; unit: string }> = {
  blood_pressure: { label: 'Tension artérielle', unit: 'mmHg' },
  weight: { label: 'Poids', unit: 'kg' },
  temperature: { label: 'Température', unit: '°C' },
  glycemia: { label: 'Glycémie', unit: 'g/L' },
  heart_rate: { label: 'Fréquence cardiaque', unit: 'bpm' },
  custom: { label: 'Mesure libre', unit: '' },
};

export const PRESET_BIOMARKERS: Array<{
  marker: string;
  unit: string;
  refMin?: number;
  refMax?: number;
}> = [
  { marker: 'Ferritine', unit: 'µg/L', refMin: 20, refMax: 200 },
  { marker: 'Vitamine D (25-OH)', unit: 'ng/mL', refMin: 30, refMax: 80 },
  { marker: 'TSH (Thyroïde)', unit: 'mUI/L', refMin: 0.4, refMax: 4.0 },
  { marker: 'Glycémie à jeun', unit: 'g/L', refMin: 0.7, refMax: 1.1 },
  { marker: 'Cholestérol total', unit: 'g/L', refMin: 1.4, refMax: 2.0 },
  { marker: 'Cholestérol LDL', unit: 'g/L', refMin: 0.5, refMax: 1.3 },
  { marker: 'Hémoglobine', unit: 'g/dL', refMin: 12.0, refMax: 16.5 },
  { marker: 'Vitamine B12', unit: 'pg/mL', refMin: 200, refMax: 900 },
  { marker: 'Magnésium sérique', unit: 'mg/L', refMin: 17, refMax: 24 },
  { marker: 'CRP (Inflammation)', unit: 'mg/L', refMin: 0, refMax: 5 },
  { marker: 'HbA1c', unit: '%', refMin: 4.0, refMax: 5.7 },
];

export const BLOOD_GROUPS = ['Inconnu', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
