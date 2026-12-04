import jsPDF from 'jspdf';
import { BillingDocument, GarageSettings } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import { formatEuro, formatDate } from './finance';
import { computeUnitTtcFromHt } from './billing';

function detectImageKind(dataUrl?: string): 'png' | 'jpg' | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  if (trimmed.startsWith('data:image/png')) return 'png';
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) return 'jpg';
  return null;
}

function drawImageFit(
  doc: jsPDF,
  dataUrl: string | undefined,
  boxX: number,
  boxY: number,
  maxW: number,
  maxH: number,
  alignRight = false
): boolean {
  const kind = detectImageKind(dataUrl);
  if (!kind || !dataUrl) return false;
  try {
    const props = doc.getImageProperties(dataUrl);
    const iw = Math.max(1, props.width || maxW);
    const ih = Math.max(1, props.height || maxH);
    const scale = Math.min(maxW / iw, maxH / ih);
    const drawW = iw * scale;
    const drawH = ih * scale;
    const drawX = alignRight ? boxX + (maxW - drawW) : boxX;
    const drawY = boxY + (maxH - drawH) / 2;
    doc.addImage(dataUrl, kind === 'png' ? 'PNG' : 'JPEG', drawX, drawY, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

function fmtNum(n: number): string {
  return Number(n || 0).toFixed(2).replace('.', ',');
}

function pdfSafe(text: string): string {
  return text.replace(/[\u202f\u00a0]/g, ' ');
}

function formatEuroPdf(amount: number): string {
  return pdfSafe(formatEuro(amount));
}

function formatMileagePdf(mileage: number): string {
  return String(Math.round(Number(mileage) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function buildBillingDocumentPdfBlob(
  billingDoc: BillingDocument,
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const accentBlue: [number, number, number] = [37, 99, 235];
  const darkInk: [number, number, number] = [15, 23, 42];
  const mutedInk: [number, number, number] = [100, 116, 139];

  const docTitle =
    billingDoc.type === 'facture'
      ? 'FACTURE'
      : billingDoc.type === 'odr'
      ? 'ORDRE DE RÉPARATION'
      : 'DEVIS';

  const displayNum = billingDoc.docNumber?.trim() || '—';

  const pro = garageSettings.businessProfiles?.[0] || garageSettings.proProfile;
  const sellerName = (pro?.name || garageSettings.name || 'AutoGarage Manager').trim();
  const sellerStreet = [
    pro?.streetNumber ?? garageSettings.streetNumber,
    pro?.streetExtension ?? garageSettings.streetExtension,
    pro?.streetType ?? garageSettings.streetType,
    pro?.streetName ?? garageSettings.streetName,
  ]
    .filter(Boolean)
    .join(' ');
  const sellerCity = `${pro?.postalCode ?? garageSettings.postalCode ?? ''} ${pro?.city ?? garageSettings.city ?? ''}`.trim();
  const sellerSiret = (pro?.siret || garageSettings.siret || '').trim();
  const sellerVat = (pro?.vatNumber || garageSettings.vatNumber || '').trim();
  const sellerPhone = (pro?.phone || garageSettings.phone || '').trim();
  const sellerEmail = (pro?.email || garageSettings.email || '').trim();

  // Top-left logo or monogram
  const hasLogo = drawImageFit(doc, garageSettings.logoDataUrl, 16, 14, 38, 14, false);
  if (!hasLogo) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...darkInk);
    doc.text(sellerName.slice(0, 2).toUpperCase(), 16, 24);
  }

  // Top-right Document Title, N°, Date
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...accentBlue);
  doc.text(docTitle, 194, 20, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...darkInk);
  doc.text(`N° ${displayNum}`, 194, 27, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...mutedInk);
  doc.text(formatDate(billingDoc.issueDate), 194, 33, { align: 'right' });

  // Garage Details block on Left
  let leftY = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...darkInk);
  doc.text(sellerName.toUpperCase(), 16, leftY, { maxWidth: 110 });
  leftY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedInk);
  if (sellerStreet) {
    doc.text(sellerStreet, 16, leftY, { maxWidth: 110 });
    leftY += 4.2;
  }
  if (sellerCity) {
    doc.text(sellerCity, 16, leftY, { maxWidth: 110 });
    leftY += 4.2;
  }
  if (sellerPhone) {
    doc.text(`Tel : ${sellerPhone}`, 16, leftY, { maxWidth: 110 });
    leftY += 4.2;
  }
  if (sellerEmail) {
    doc.text(sellerEmail, 16, leftY, { maxWidth: 110 });
    leftY += 4.2;
  }
  if (sellerSiret) {
    doc.text(`SIRET : ${sellerSiret}${sellerVat ? `  ·  TVA : ${sellerVat}` : ''}`, 16, leftY, { maxWidth: 110 });
    leftY += 4.2;
  }

  // Divider
  let currentY = Math.max(leftY + 4, 65);
  doc.setDrawColor(226, 232, 240);
  doc.line(16, currentY, 194, currentY);
  currentY += 7;

  // Two-column CLIENT | VEHICULE
  const infoStartY = currentY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('CLIENT', 16, infoStartY);
  doc.text('VEHICULE', 110, infoStartY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...darkInk);
  doc.text((billingDoc.clientName || 'Client').toUpperCase(), 16, infoStartY + 5, { maxWidth: 88 });

  const vehicleTitle =
    billingDoc.vehicleLabel ||
    [billingDoc.vehicleMake, billingDoc.vehicleModel].filter(Boolean).join(' ') ||
    '—';
  doc.text(vehicleTitle.toUpperCase(), 110, infoStartY + 5, { maxWidth: 84 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedInk);
  let cy = infoStartY + 10;
  if (billingDoc.clientAddress) {
    doc.text(billingDoc.clientAddress, 16, cy, { maxWidth: 88 });
    cy += 4.2;
  }
  const clientCityLine = [billingDoc.clientPostalCode, billingDoc.clientCity].filter(Boolean).join(' ');
  if (clientCityLine) {
    doc.text(clientCityLine, 16, cy, { maxWidth: 88 });
    cy += 4.2;
  }
  if (billingDoc.clientSiret) {
    doc.text(`SIRET : ${billingDoc.clientSiret}`, 16, cy, { maxWidth: 88 });
    cy += 4.2;
  }
  if (billingDoc.clientPhone || billingDoc.clientEmail) {
    doc.text([billingDoc.clientPhone, billingDoc.clientEmail].filter(Boolean).join(' · '), 16, cy, {
      maxWidth: 88,
    });
    cy += 4.2;
  }

  let vy = infoStartY + 10;
  if (billingDoc.vehiclePlate) {
    doc.text(`Immat : ${billingDoc.vehiclePlate}`, 110, vy, { maxWidth: 84 });
    vy += 4.2;
  }
  if (billingDoc.vehicleMileage) {
    doc.text(`Kms : ${formatMileagePdf(billingDoc.vehicleMileage)}`, 110, vy, { maxWidth: 84 });
    vy += 4.2;
  }
  if (billingDoc.vehicleVin) {
    doc.text(`VIN : ${billingDoc.vehicleVin}`, 110, vy, { maxWidth: 84 });
    vy += 4.2;
  }

  currentY = Math.max(cy, vy) + 6;

  // Table Header: TYPE | RÉF | DÉSIGNATION | QTÉ | PU HT | PU TTC | REM% | TOTAL HT | TOTAL TTC
  const drawTableHeader = (y: number) => {
    doc.setFillColor(...darkInk);
    doc.rect(16, y, 178, 7.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('TYPE', 18, y + 5);
    doc.text('RÉF', 33, y + 5);
    doc.text('DÉSIGNATION', 49, y + 5);
    doc.text('QTÉ', 106, y + 5, { align: 'right' });
    doc.text('PU HT', 123, y + 5, { align: 'right' });
    doc.text('PU TTC', 140, y + 5, { align: 'right' });
    doc.text('REM%', 153, y + 5, { align: 'right' });
    doc.text('TOTAL HT', 172, y + 5, { align: 'right' });
    doc.text('TOTAL TTC', 192, y + 5, { align: 'right' });
  };

  drawTableHeader(currentY);
  currentY += 7.5;

  const lines = billingDoc.lines || [];
  if (lines.length === 0) {
    doc.setDrawColor(226, 232, 240);
    doc.line(16, currentY + 9, 194, currentY + 9);
    doc.setTextColor(...mutedInk);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.text('Aucune ligne enregistrée', 20, currentY + 6);
    currentY += 9;
  } else {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const wrappedDesc = doc.splitTextToSize(line.designation || 'Prestation', 44) as string[];
      const rowH = Math.max(8, wrappedDesc.length * 3.8 + 4);

      if (currentY + rowH > 235) {
        doc.addPage();
        currentY = 18;
        drawTableHeader(currentY);
        currentY += 7.5;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(16, currentY + rowH, 194, currentY + rowH);

      const typeLabel =
        line.type === 'labor'
          ? 'MO'
          : line.type === 'forfait'
          ? 'FORFAIT'
          : line.type === 'tax_siv'
          ? 'TAXE CG'
          : 'PIECE';
      const typeColor: [number, number, number] =
        line.type === 'labor'
          ? [37, 99, 235]
          : line.type === 'forfait'
          ? [124, 58, 237]
          : line.type === 'tax_siv'
          ? [217, 119, 6]
          : [5, 150, 105];

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...typeColor);
      doc.text(typeLabel, 18, currentY + 5.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...mutedInk);
      doc.text((line.ref || '').slice(0, 8), 33, currentY + 5.2);

      doc.setFontSize(7.5);
      doc.setTextColor(...darkInk);
      doc.text(wrappedDesc, 49, currentY + 5.2);

      const unitTtc = computeUnitTtcFromHt(line.unitPriceHt, line.vatRate);
      doc.setTextColor(...mutedInk);
      doc.text(fmtNum(line.qty), 106, currentY + 5.2, { align: 'right' });
      doc.text(fmtNum(line.unitPriceHt), 123, currentY + 5.2, { align: 'right' });
      doc.text(fmtNum(unitTtc), 140, currentY + 5.2, { align: 'right' });
      doc.text(line.discountPercent > 0 ? `${line.discountPercent}%` : '0%', 153, currentY + 5.2, {
        align: 'right',
      });

      doc.setTextColor(...darkInk);
      doc.text(formatEuroPdf(line.totalHt), 172, currentY + 5.2, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...accentBlue);
      doc.text(formatEuroPdf(line.totalTtc), 192, currentY + 5.2, { align: 'right' });

      currentY += rowH;
    }
  }

  // Right-aligned Totals Block
  currentY += 7;
  if (currentY > 215) {
    doc.addPage();
    currentY = 20;
  }

  const labelX = 122;
  const valX = 192;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedInk);

  doc.text('Total pieces HT', labelX, currentY);
  doc.setTextColor(...darkInk);
  doc.text(formatEuroPdf(billingDoc.partsHt), valX, currentY, { align: 'right' });
  currentY += 5.2;

  doc.setTextColor(...mutedInk);
  const moRateLabel =
    billingDoc.laborHt > 0 && billingDoc.appliedLaborRateHt
      ? `Total MO HT (${billingDoc.appliedLaborRateHt}€/h)`
      : 'Total MO HT';
  doc.text(moRateLabel, labelX, currentY);
  doc.setTextColor(...darkInk);
  doc.text(formatEuroPdf(billingDoc.laborHt), valX, currentY, { align: 'right' });
  currentY += 5.2;

  if (billingDoc.forfaitsHt > 0) {
    doc.setTextColor(...mutedInk);
    doc.text('Total forfaits HT', labelX, currentY);
    doc.setTextColor(...darkInk);
    doc.text(formatEuroPdf(billingDoc.forfaitsHt), valX, currentY, { align: 'right' });
    currentY += 5.2;
  }

  if (billingDoc.sivTotal > 0) {
    doc.setTextColor(...mutedInk);
    doc.text('Taxe carte grise (0% TVA)', labelX, currentY);
    doc.setTextColor(...darkInk);
    doc.text(formatEuroPdf(billingDoc.sivTotal), valX, currentY, { align: 'right' });
    currentY += 5.2;
  }

  doc.setTextColor(...mutedInk);
  doc.text('Total HT', labelX, currentY);
  doc.setTextColor(...darkInk);
  doc.text(formatEuroPdf(billingDoc.totalHt), valX, currentY, { align: 'right' });
  currentY += 5.2;

  const nonSivHt = Math.max(0, billingDoc.totalHt - billingDoc.sivTotal);
  const vatPctLabel =
    nonSivHt > 0 && billingDoc.totalTva > 0
      ? `TVA ${((billingDoc.totalTva / nonSivHt) * 100).toFixed(1).replace('.', ',')}%`
      : 'TVA 0,0%';
  doc.setTextColor(...mutedInk);
  doc.text(vatPctLabel, labelX, currentY);
  doc.setTextColor(...darkInk);
  doc.text(formatEuroPdf(billingDoc.totalTva), valX, currentY, { align: 'right' });
  currentY += 3.5;

  doc.setDrawColor(...darkInk);
  doc.line(labelX, currentY, valX, currentY);
  currentY += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...darkInk);
  doc.text('Total TTC', labelX, currentY);
  doc.setTextColor(...accentBlue);
  doc.text(formatEuroPdf(billingDoc.totalTtc), valX, currentY, { align: 'right' });
  currentY += 10;

  // Notes & Signature if present
  if (billingDoc.notes && currentY < 260) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('NOTES', 16, currentY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedInk);
    doc.text(billingDoc.notes.slice(0, 240), 16, currentY + 4.5, { maxWidth: 115 });
  }
  if (garageSettings.signatureDataUrl && currentY < 258) {
    drawImageFit(doc, garageSettings.signatureDataUrl, 146, currentY, 48, 18, true);
  }

  // Footer legal line
  doc.setDrawColor(226, 232, 240);
  doc.line(16, 281, 194, 281);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  const footerLine = [
    sellerName,
    sellerSiret ? `SIRET ${sellerSiret}` : '',
    sellerVat
      ? `TVA ${sellerVat}`
      : billingDoc.totalTva === 0 && garageSettings.tvaMention
      ? garageSettings.tvaMention
      : '',
    'Document généré par AutoGarage Manager',
  ]
    .filter(Boolean)
    .join(' — ');
  doc.text(footerLine, 105, 286, { align: 'center', maxWidth: 180 });

  const safeNum = displayNum.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${billingDoc.type.toUpperCase()}_${safeNum}.pdf`;
  return {
    blob: doc.output('blob'),
    fileName,
  };
}
