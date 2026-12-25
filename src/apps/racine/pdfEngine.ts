import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import {
  computeCorrelations,
  formatFullFrDate,
  formatHours,
  formatShortFrDate,
  offsetDateIso,
  todayIso,
} from './storage';
import {
  INTAKE_SLOT_LABELS,
  VITAL_LABELS,
  type AppointmentEntry,
  type RacineProfile,
} from './types';

function safePdfText(raw: string): string {
  return (raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0|\u202F/g, ' ')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/µ/g, 'u')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = safePdfText(text);
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const SAGE = rgb(0.31, 0.494, 0.408); // #4F7E68
const SAGE_SOFT = rgb(0.935, 0.96, 0.947);
const INK = rgb(0.11, 0.14, 0.13);
const MUTED = rgb(0.41, 0.45, 0.43);
const BORDER = rgb(0.84, 0.87, 0.85);
const CRIMSON = rgb(0.75, 0.24, 0.22);
const CRIMSON_SOFT = rgb(0.985, 0.94, 0.935);
const WHITE = rgb(1, 1, 1);

function drawMedicalCross(page: PDFPage, cx: number, cy: number, size: number, fg: RGB, bg: RGB) {
  const r = size / 2;
  page.drawCircle({ x: cx, y: cy, size: r, color: fg });
  page.drawRectangle({
    x: cx - r * 0.18,
    y: cy - r * 0.54,
    width: r * 0.36,
    height: r * 1.08,
    color: bg,
  });
  page.drawRectangle({
    x: cx - r * 0.54,
    y: cy - r * 0.18,
    width: r * 1.08,
    height: r * 0.36,
    color: bg,
  });
}

export interface AppointmentReportOptions {
  daysWindow: number; // 14, 30, 90, 180
  mode: 'complete' | 'light';
  appointment?: AppointmentEntry | null;
  includeSensitiveIds?: boolean;
}

export function buildAppointmentMarkdown(
  profile: RacineProfile,
  options: AppointmentReportOptions,
): string {
  const cutoff = offsetDateIso(-options.daysWindow);
  const scopedEntries = profile.entries
    .filter((e) => e.date >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date));
  const activeTreatments = profile.treatments.filter((t) => t.active);
  const correlations = computeCorrelations(profile.entries, options.daysWindow).slice(0, 5);

  // Symptom frequencies
  const symMap = new Map<string, { count: number; totalInt: number; maxInt: number }>();
  for (const e of scopedEntries) {
    for (const s of e.symptoms) {
      const prev = symMap.get(s.name) ?? { count: 0, totalInt: 0, maxInt: 0 };
      prev.count += 1;
      prev.totalInt += s.intensity;
      prev.maxInt = Math.max(prev.maxInt, s.intensity);
      symMap.set(s.name, prev);
    }
  }

  const lines: string[] = [];
  const personName = profile.emergency.fullName || profile.name;
  lines.push(`# Synthèse médicale — ${personName}`);
  lines.push(
    `Période : ${options.daysWindow} derniers jours · Édité le ${formatFullFrDate(todayIso())} · Format ${
      options.mode === 'complete' ? 'Complet' : 'Allégé'
    }`,
  );
  lines.push('');

  if (options.appointment) {
    lines.push(
      `## Rendez-vous préparé : ${options.appointment.practitioner} (${options.appointment.specialty})`,
    );
    lines.push(
      `Date : ${formatShortFrDate(options.appointment.date)}${
        options.appointment.time ? ` à ${options.appointment.time}` : ''
      } — Motif : ${options.appointment.reason || 'Consultation'}`,
    );
    if (options.appointment.questions.length > 0) {
      lines.push('');
      lines.push('### Questions à aborder');
      for (const q of options.appointment.questions) {
        lines.push(`- [${q.asked ? 'x' : ' '}] ${q.text}`);
      }
    }
    lines.push('');
  }

  lines.push('## Repères médicaux');
  lines.push(`- Groupe sanguin : ${profile.emergency.bloodGroup || 'Inconnu'}`);
  if (profile.emergency.allergies) lines.push(`- Allergies : ${profile.emergency.allergies}`);
  if (profile.emergency.conditions) lines.push(`- Antécédents : ${profile.emergency.conditions}`);
  lines.push('');

  lines.push(`## Traitements actifs (${activeTreatments.length})`);
  if (activeTreatments.length === 0) {
    lines.push('- Aucun traitement actif renseigné.');
  } else {
    for (const t of activeTreatments) {
      const slots = t.slots.map((s) => INTAKE_SLOT_LABELS[s]).join(', ');
      lines.push(`- **${t.name}** ${t.dosage} — ${slots} (${t.frequency})`);
    }
  }
  lines.push('');

  lines.push(`## Symptômes observés (${scopedEntries.length} jours renseignés)`);
  if (symMap.size === 0) {
    lines.push('- Aucun symptôme signalé sur la période.');
  } else {
    for (const [name, stats] of Array.from(symMap.entries()).sort(
      (a, b) => b[1].count - a[1].count,
    )) {
      const avg = (stats.totalInt / stats.count).toFixed(1);
      lines.push(`- **${name}** : ${stats.count} jour(s), intensité moy. ${avg}/5 (max ${stats.maxInt}/5)`);
    }
  }

  if (options.mode === 'complete' && correlations.length > 0) {
    lines.push('');
    lines.push('## Pistes de corrélations observées');
    for (const c of correlations) {
      lines.push(
        `- ${c.symptom} avec « ${c.factor} » : ${c.symptomOnFactorDays}/${c.daysWithFactor} jours (${c.rateWithFactor}% vs ${c.rateWithoutFactor}% sans ce facteur)`,
      );
    }
  }

  return lines.join('\n');
}

export async function generateAppointmentReportPdf(
  profile: RacineProfile,
  options: AppointmentReportOptions,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 22) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(34);
    y -= 8;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth - margin, y },
      thickness: 0.75,
      color: BORDER,
    });
    y -= 16;
    page.drawText(safePdfText(title), { x: margin, y, size: 11.5, font: bold, color: SAGE });
    y -= 14;
  };

  const drawParagraph = (text: string, size = 9.5, color = INK, isBold = false, indent = 0) => {
    const f = isBold ? bold : regular;
    const lines = wrapText(text, f, size, contentWidth - indent);
    for (const line of lines) {
      ensureSpace(size + 5);
      page.drawText(line, { x: margin + indent, y, size, font: f, color });
      y -= size + 4;
    }
  };

  // Top Header Band
  const headerH = 62;
  page.drawRectangle({
    x: margin,
    y: y - headerH,
    width: contentWidth,
    height: headerH,
    color: SAGE_SOFT,
    borderColor: BORDER,
    borderWidth: 0.75,
  });

  drawMedicalCross(page, margin + 24, y - headerH / 2, 24, SAGE, WHITE);

  const personName = profile.emergency.fullName || profile.name;
  page.drawText(safePdfText(`Synthese de consultation - ${personName}`), {
    x: margin + 46,
    y: y - 24,
    size: 14,
    font: bold,
    color: INK,
  });

  const subtitle = `Periode : ${options.daysWindow} derniers jours  |  Mode ${
    options.mode === 'complete' ? 'Complet' : 'Allege'
  }  |  Edite le ${formatShortFrDate(todayIso())}`;
  page.drawText(safePdfText(subtitle), {
    x: margin + 46,
    y: y - 43,
    size: 9,
    font: regular,
    color: MUTED,
  });

  y -= headerH + 14;

  // Profile / Allergies Quick Strip
  const birth = profile.emergency.birthDate
    ? `Ne(e) le ${formatShortFrDate(profile.emergency.birthDate)}`
    : '';
  const blood = `Groupe sanguin : ${profile.emergency.bloodGroup || 'Inconnu'}`;
  const doctor = profile.emergency.primaryDoctor
    ? `Medecin traitant : ${profile.emergency.primaryDoctor}`
    : '';
  const metaLine = [birth, blood, doctor].filter(Boolean).join('   |   ');
  if (metaLine) {
    drawParagraph(metaLine, 9, MUTED);
  }
  if (profile.emergency.allergies) {
    drawParagraph(`Allergies signalees : ${profile.emergency.allergies}`, 9.5, CRIMSON, true);
  }
  if (profile.emergency.conditions) {
    drawParagraph(`Antecedents / pathologies : ${profile.emergency.conditions}`, 9.5, INK);
  }

  // Appointment block & Questions
  if (options.appointment) {
    const rdv = options.appointment;
    drawSectionTitle(`Rendez-vous : ${rdv.practitioner} (${rdv.specialty})`);
    drawParagraph(
      `Date : ${formatShortFrDate(rdv.date)}${rdv.time ? ` a ${rdv.time}` : ''}${
        rdv.reason ? `  -  Motif : ${rdv.reason}` : ''
      }`,
      9.5,
      INK,
      true,
    );
    if (rdv.questions.length > 0) {
      y -= 2;
      drawParagraph('Questions preparees pour la consultation :', 9, MUTED, true);
      for (const q of rdv.questions) {
        drawParagraph(`[ ${q.asked ? 'X' : ' '} ]  ${q.text}`, 9.5, INK, false, 8);
      }
    }
  }

  // Active Treatments
  const activeTreatments = profile.treatments.filter((t) => t.active);
  drawSectionTitle(`Traitements & complements en cours (${activeTreatments.length})`);
  if (activeTreatments.length === 0) {
    drawParagraph('Aucun traitement actif renseigne.', 9.5, MUTED);
  } else {
    for (const t of activeTreatments) {
      const slots = t.slots.map((s) => INTAKE_SLOT_LABELS[s]).join(', ');
      const line = `- ${t.name} ${t.dosage} (${slots} - ${t.frequency})${
        t.notes ? ` : ${t.notes}` : ''
      }`;
      drawParagraph(line, 9.5, INK, false, 4);
    }
  }

  // Period summary (Journal & Symptoms)
  const cutoff = offsetDateIso(-options.daysWindow);
  const scopedEntries = profile.entries
    .filter((e) => e.date >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date));

  drawSectionTitle(`Journal & symptomes (${options.daysWindow} derniers jours)`);
  if (scopedEntries.length === 0) {
    drawParagraph('Aucune saisie quotidienne sur cette periode.', 9.5, MUTED);
  } else {
    const avgSleep =
      scopedEntries.reduce((acc, e) => acc + e.sleepHours, 0) / scopedEntries.length;
    const avgEnergy =
      scopedEntries.reduce((acc, e) => acc + e.energy, 0) / scopedEntries.length;
    const avgMood = scopedEntries.reduce((acc, e) => acc + e.mood, 0) / scopedEntries.length;
    drawParagraph(
      `${scopedEntries.length} jours renseignes  |  Sommeil moyen : ${formatHours(
        avgSleep,
      )}  |  Energie moy. : ${avgEnergy.toFixed(1)}/5  |  Humeur moy. : ${avgMood.toFixed(1)}/5`,
      9.5,
      INK,
      true,
    );

    const symMap = new Map<string, { count: number; totalInt: number; maxInt: number; zones: Set<string> }>();
    for (const e of scopedEntries) {
      for (const s of e.symptoms) {
        const prev = symMap.get(s.name) ?? {
          count: 0,
          totalInt: 0,
          maxInt: 0,
          zones: new Set<string>(),
        };
        prev.count += 1;
        prev.totalInt += s.intensity;
        prev.maxInt = Math.max(prev.maxInt, s.intensity);
        if (s.zone) prev.zones.add(s.zone);
        symMap.set(s.name, prev);
      }
    }

    if (symMap.size === 0) {
      drawParagraph('Aucun symptome particulier signale sur la periode.', 9.5, MUTED);
    } else {
      y -= 2;
      for (const [name, stats] of Array.from(symMap.entries()).sort(
        (a, b) => b[1].count - a[1].count,
      )) {
        const avg = (stats.totalInt / stats.count).toFixed(1);
        const zonesStr = stats.zones.size > 0 ? ` [${Array.from(stats.zones).join(', ')}]` : '';
        drawParagraph(
          `- ${name}${zonesStr} : ${stats.count} jour(s)  |  Intensite moy. ${avg}/5 (pic ${stats.maxInt}/5)`,
          9.5,
          INK,
          false,
          4,
        );
      }
    }
  }

  // Complete Mode extra sections
  if (options.mode === 'complete') {
    // Vitals summary
    const scopedVitals = profile.vitals
      .filter((v) => v.date >= cutoff)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (scopedVitals.length > 0) {
      drawSectionTitle('Dernieres constantes mesurees');
      const latestByType = new Map<string, typeof scopedVitals>();
      for (const v of scopedVitals) {
        const key = v.type === 'custom' ? v.customLabel || 'Mesure' : VITAL_LABELS[v.type].label;
        const arr = latestByType.get(key) ?? [];
        arr.push(v);
        latestByType.set(key, arr);
      }
      for (const [label, list] of latestByType.entries()) {
        const latest = list[0];
        const formattedVal =
          latest.type === 'blood_pressure'
            ? `${latest.value}/${latest.secondaryValue ?? '-'} ${latest.unit}${
                latest.pulse ? ` (pouls ${latest.pulse} bpm)` : ''
              }`
            : `${latest.value} ${latest.unit}`;
        drawParagraph(
          `- ${label} : ${formattedVal} le ${formatShortFrDate(latest.date)} (${list.length} mesure(s) sur la periode)`,
          9.5,
          INK,
          false,
          4,
        );
      }
    }

    // Correlations
    const correlations = computeCorrelations(profile.entries, options.daysWindow).slice(0, 5);
    if (correlations.length > 0) {
      drawSectionTitle('Pistes de correlations observees (statistiques locales)');
      for (const c of correlations) {
        drawParagraph(
          `- ${c.symptom} + ${c.factor} : observe ${c.symptomOnFactorDays}/${c.daysWithFactor} jours (${c.rateWithFactor}% vs ${c.rateWithoutFactor}% sans ce facteur)`,
          9,
          INK,
          false,
          4,
        );
      }
    }

    // Latest Lab biomarkers
    if (profile.modules.labResults && profile.labResults.length > 0) {
      drawSectionTitle('Derniers marqueurs biologiques renseignes');
      const byMarker = new Map<string, (typeof profile.labResults)[number]>();
      for (const r of [...profile.labResults].sort((a, b) => a.date.localeCompare(b.date))) {
        byMarker.set(r.marker, r);
      }
      for (const r of Array.from(byMarker.values()).slice(0, 10)) {
        const ref =
          r.refMin !== undefined && r.refMax !== undefined
            ? ` (ref. ${r.refMin} - ${r.refMax} ${r.unit})`
            : '';
        drawParagraph(
          `- ${r.marker} : ${r.value} ${r.unit}${ref}  -  ${formatShortFrDate(r.date)}`,
          9,
          INK,
          false,
          4,
        );
      }
    }

    // Recent notes from diary
    const diaryNotes = scopedEntries.filter((e) => e.note.trim().length > 0).slice(0, 6);
    if (diaryNotes.length > 0) {
      drawSectionTitle('Notes marquantes du journal');
      for (const e of diaryNotes) {
        drawParagraph(`${formatShortFrDate(e.date)} : ${e.note}`, 9, INK, false, 4);
      }
    }
  }

  // Footer across all pages
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      safePdfText(
        `Racine (Skouar) - Document personnel de suivi hors ligne, ne constitue pas un diagnostic medical   |   Page ${
          idx + 1
        }/${pages.length}`,
      ),
      {
        x: margin,
        y: 22,
        size: 7.5,
        font: regular,
        color: MUTED,
      },
    );
  });

  return doc.save();
}

/**
 * Generates an A4 printable sheet containing a crisp cut-out & fold ICE Wallet Card
 * (credit card dimensions: 85.6mm x 54mm per face = 242.6pt x 153pt).
 */
export async function generateIceWalletCardPdf(
  profile: RacineProfile,
  includeAdminIds: boolean,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);

  const cardW = 243;
  const cardH = 154;
  const startX = (595.28 - cardW * 2) / 2;
  const topY = 610;

  page.drawText(safePdfText('Carte d\'Urgence Medicale (ICE) - Format portefeuille'), {
    x: startX,
    y: topY + 188,
    size: 13,
    font: bold,
    color: INK,
  });
  page.drawText(
    safePdfText(
      'Imprimez a 100%, decoupez le contour exterieur, pliez au centre et glissez dans votre portefeuille.',
    ),
    {
      x: startX,
      y: topY + 170,
      size: 9,
      font: regular,
      color: MUTED,
    },
  );

  // Outer dashed-style frame for both faces (Recto left, Verso right)
  page.drawRectangle({
    x: startX,
    y: topY,
    width: cardW,
    height: cardH,
    color: WHITE,
    borderColor: CRIMSON,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: startX + cardW,
    y: topY,
    width: cardW,
    height: cardH,
    color: WHITE,
    borderColor: SAGE,
    borderWidth: 1,
  });

  // RECTO (Left) — Identity, Blood Group, Allergies, ICE contacts
  page.drawRectangle({
    x: startX,
    y: topY + cardH - 32,
    width: cardW,
    height: 32,
    color: CRIMSON,
  });
  drawMedicalCross(page, startX + 18, topY + cardH - 16, 16, WHITE, CRIMSON);
  page.drawText(safePdfText('URGENCE MEDICALE - ICE'), {
    x: startX + 32,
    y: topY + cardH - 20,
    size: 9.5,
    font: bold,
    color: WHITE,
  });

  const em = profile.emergency;
  let ry = topY + cardH - 46;
  page.drawText(safePdfText(em.fullName || profile.name), {
    x: startX + 12,
    y: ry,
    size: 11,
    font: bold,
    color: INK,
  });
  ry -= 13;
  const subId = [
    em.birthDate ? `Ne(e) le ${formatShortFrDate(em.birthDate)}` : '',
    `Groupe : ${em.bloodGroup || 'Inconnu'}`,
  ]
    .filter(Boolean)
    .join('   |   ');
  page.drawText(safePdfText(subId), { x: startX + 12, y: ry, size: 8, font: regular, color: MUTED });
  ry -= 16;

  page.drawText(safePdfText('ALLERGIES :'), {
    x: startX + 12,
    y: ry,
    size: 7.5,
    font: bold,
    color: CRIMSON,
  });
  ry -= 10;
  for (const line of wrapText(em.allergies || 'Aucune signalee', regular, 8, cardW - 24).slice(0, 2)) {
    page.drawText(line, { x: startX + 12, y: ry, size: 8, font: regular, color: INK });
    ry -= 10;
  }

  ry -= 5;
  page.drawText(safePdfText('PERSONNES A PREVENIR (ICE) :'), {
    x: startX + 12,
    y: ry,
    size: 7.5,
    font: bold,
    color: SAGE,
  });
  ry -= 11;
  if (em.icePrimary.name || em.icePrimary.phone) {
    const ice1 = `${em.icePrimary.name}${em.icePrimary.relation ? ` (${em.icePrimary.relation})` : ''} : ${em.icePrimary.phone}`;
    page.drawText(safePdfText(ice1).slice(0, 44), {
      x: startX + 12,
      y: ry,
      size: 8,
      font: bold,
      color: INK,
    });
    ry -= 11;
  } else {
    page.drawText(safePdfText('Contact ICE 1 a completer'), {
      x: startX + 12,
      y: ry,
      size: 8,
      font: regular,
      color: MUTED,
    });
    ry -= 11;
  }
  if (em.iceSecondary.name || em.iceSecondary.phone) {
    const ice2 = `${em.iceSecondary.name}${em.iceSecondary.relation ? ` (${em.iceSecondary.relation})` : ''} : ${em.iceSecondary.phone}`;
    page.drawText(safePdfText(ice2).slice(0, 44), {
      x: startX + 12,
      y: ry,
      size: 7.8,
      font: regular,
      color: INK,
    });
  }

  // VERSO (Right) — Conditions, Vital Treatments, Doctor, Optional Admin
  const vx = startX + cardW;
  page.drawRectangle({
    x: vx,
    y: topY + cardH - 32,
    width: cardW,
    height: 32,
    color: SAGE,
  });
  page.drawText(safePdfText('TRAITEMENTS & REPERES'), {
    x: vx + 12,
    y: topY + cardH - 20,
    size: 9.5,
    font: bold,
    color: WHITE,
  });

  let vy = topY + cardH - 46;
  const activeTreatments = profile.treatments.filter((t) => t.active);
  const trtSummary =
    em.vitalTreatmentsNote.trim() ||
    activeTreatments.map((t) => `${t.name} ${t.dosage}`).join(', ') ||
    'Aucun traitement renseigne';

  page.drawText(safePdfText('TRAITEMENTS EN COURS :'), {
    x: vx + 12,
    y: vy,
    size: 7.5,
    font: bold,
    color: SAGE,
  });
  vy -= 10;
  for (const line of wrapText(trtSummary, regular, 8, cardW - 24).slice(0, 3)) {
    page.drawText(line, { x: vx + 12, y: vy, size: 8, font: regular, color: INK });
    vy -= 10;
  }

  vy -= 4;
  if (em.conditions.trim()) {
    page.drawText(safePdfText('ANTECEDENTS :'), {
      x: vx + 12,
      y: vy,
      size: 7.5,
      font: bold,
      color: SAGE,
    });
    vy -= 10;
    for (const line of wrapText(em.conditions, regular, 8, cardW - 24).slice(0, 2)) {
      page.drawText(line, { x: vx + 12, y: vy, size: 8, font: regular, color: INK });
      vy -= 10;
    }
    vy -= 3;
  }

  if (em.primaryDoctor.trim()) {
    const docStr = `Medecin : ${em.primaryDoctor}${em.primaryDoctorPhone ? ` (${em.primaryDoctorPhone})` : ''}`;
    page.drawText(safePdfText(docStr).slice(0, 46), {
      x: vx + 12,
      y: vy,
      size: 7.8,
      font: bold,
      color: INK,
    });
    vy -= 11;
  }

  if (includeAdminIds && (em.socialSecurityNumber || em.mutuelleName)) {
    if (em.socialSecurityNumber) {
      page.drawText(safePdfText(`N Secu : ${em.socialSecurityNumber}`), {
        x: vx + 12,
        y: vy,
        size: 7.5,
        font: regular,
        color: MUTED,
      });
      vy -= 10;
    }
    if (em.mutuelleName) {
      page.drawText(
        safePdfText(`Mutuelle : ${em.mutuelleName}${em.mutuelleNumber ? ` - ${em.mutuelleNumber}` : ''}`).slice(0, 48),
        {
          x: vx + 12,
          y: vy,
          size: 7.5,
          font: regular,
          color: MUTED,
        },
      );
    }
  }

  page.drawText(safePdfText(`Maj ${formatShortFrDate(todayIso())} - Racine (Skouar)`), {
    x: vx + 12,
    y: topY + 8,
    size: 6.5,
    font: regular,
    color: MUTED,
  });

  // Cut labels
  page.drawText(safePdfText('RECTO'), { x: startX + 102, y: topY - 14, size: 8, font: bold, color: MUTED });
  page.drawText(safePdfText('VERSO'), { x: vx + 102, y: topY - 14, size: 8, font: bold, color: MUTED });

  return doc.save();
}

export async function generateIceA4Pdf(
  profile: RacineProfile,
  includeAdminIds: boolean,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);

  const margin = 44;
  const contentW = 595.28 - margin * 2;
  let y = 841.89 - margin;

  // Crimson emergency header
  page.drawRectangle({
    x: margin,
    y: y - 64,
    width: contentW,
    height: 64,
    color: CRIMSON,
  });
  drawMedicalCross(page, margin + 28, y - 32, 28, WHITE, CRIMSON);
  page.drawText(safePdfText("FICHE D'URGENCE MEDICALE (ICE)"), {
    x: margin + 54,
    y: y - 28,
    size: 15,
    font: bold,
    color: WHITE,
  });
  page.drawText(
    safePdfText(
      `${profile.emergency.fullName || profile.name}   |   Mise a jour le ${formatShortFrDate(todayIso())}`,
    ),
    {
      x: margin + 54,
      y: y - 47,
      size: 10,
      font: regular,
      color: WHITE,
    },
  );
  y -= 86;

  const drawBox = (title: string, lines: string[], urgent = false) => {
    const cleanLines: string[] = [];
    for (const l of lines) {
      cleanLines.push(...wrapText(l, regular, 10, contentW - 24));
    }
    const h = 30 + Math.max(1, cleanLines.length) * 15 + 10;
    page.drawRectangle({
      x: margin,
      y: y - h,
      width: contentW,
      height: h,
      color: urgent ? CRIMSON_SOFT : WHITE,
      borderColor: urgent ? CRIMSON : BORDER,
      borderWidth: urgent ? 1.1 : 0.75,
    });
    page.drawText(safePdfText(title), {
      x: margin + 12,
      y: y - 19,
      size: 10.5,
      font: bold,
      color: urgent ? CRIMSON : SAGE,
    });
    let ly = y - 37;
    if (cleanLines.length === 0) {
      page.drawText(safePdfText('Non renseigne'), { x: margin + 12, y: ly, size: 9.5, font: regular, color: MUTED });
    } else {
      for (const cl of cleanLines) {
        page.drawText(cl, { x: margin + 12, y: ly, size: 10, font: regular, color: INK });
        ly -= 15;
      }
    }
    y -= h + 14;
  };

  const em = profile.emergency;
  drawBox('Identite & Reperes', [
    `Nom complet : ${em.fullName || profile.name}`,
    `Date de naissance : ${em.birthDate ? formatShortFrDate(em.birthDate) : 'Non renseignee'}   |   Groupe sanguin : ${
      em.bloodGroup || 'Inconnu'
    }`,
    em.primaryDoctor
      ? `Medecin traitant : ${em.primaryDoctor}${em.primaryDoctorPhone ? ` - ${em.primaryDoctorPhone}` : ''}`
      : 'Medecin traitant : Non renseigne',
  ]);

  drawBox(
    'Allergies & points de vigilance',
    [
      `Allergies : ${em.allergies || 'Aucune signalee'}`,
      em.conditions ? `Antecedents / pathologies : ${em.conditions}` : '',
    ].filter(Boolean),
    true,
  );

  const activeTreatments = profile.treatments.filter((t) => t.active);
  const treatmentLines = activeTreatments.map(
    (t) =>
      `- ${t.name} ${t.dosage} (${t.slots.map((s) => INTAKE_SLOT_LABELS[s]).join(', ')} - ${t.frequency})`,
  );
  if (em.vitalTreatmentsNote.trim()) {
    treatmentLines.unshift(em.vitalTreatmentsNote.trim());
  }
  drawBox('Traitements en cours', treatmentLines);

  const contacts: string[] = [];
  if (em.icePrimary.name || em.icePrimary.phone) {
    contacts.push(
      `Contact 1 : ${em.icePrimary.name}${em.icePrimary.relation ? ` (${em.icePrimary.relation})` : ''}  -  ${
        em.icePrimary.phone
      }`,
    );
  }
  if (em.iceSecondary.name || em.iceSecondary.phone) {
    contacts.push(
      `Contact 2 : ${em.iceSecondary.name}${em.iceSecondary.relation ? ` (${em.iceSecondary.relation})` : ''}  -  ${
        em.iceSecondary.phone
      }`,
    );
  }
  drawBox('Personnes a prevenir en cas d\'urgence (ICE)', contacts);

  if (includeAdminIds && (em.socialSecurityNumber || em.mutuelleName || em.extraNotes)) {
    drawBox(
      'Informations administratives & notes',
      [
        em.socialSecurityNumber ? `Numero de Securite sociale : ${em.socialSecurityNumber}` : '',
        em.mutuelleName
          ? `Mutuelle : ${em.mutuelleName}${em.mutuelleNumber ? ` (N ${em.mutuelleNumber})` : ''}`
          : '',
        em.organDonorNote ? `Directives / Don : ${em.organDonorNote}` : '',
        em.extraNotes ? `Notes : ${em.extraNotes}` : '',
      ].filter(Boolean),
    );
  }

  page.drawText(
    safePdfText('Document genere localement par Racine (Skouar) - A conserver dans un endroit accessible.'),
    {
      x: margin,
      y: 24,
      size: 8,
      font: regular,
      color: MUTED,
    },
  );

  return doc.save();
}
