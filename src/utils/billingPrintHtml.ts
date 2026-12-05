import { BillingDocument, GarageSettings } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import { formatEuro } from './finance';
import { computeUnitTtcFromHt } from './billing';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFrDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!m) return dateStr;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatFrNumber(num: number): string {
  return Number(num || 0).toFixed(2).replace('.', ',');
}

function formatMileagePlain(mileage: number): string {
  return String(Math.round(Number(mileage) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function getLineTypeMeta(type: BillingDocument['lines'][number]['type']): {
  label: string;
  color: string;
} {
  switch (type) {
    case 'labor':
      return { label: 'MO', color: '#2563eb' };
    case 'forfait':
      return { label: 'FORFAIT', color: '#7c3aed' };
    case 'tax_siv':
      return { label: 'TAXE CG', color: '#d97706' };
    case 'piece':
    default:
      return { label: 'PIECE', color: '#059669' };
  }
}

function isSafeImageDataUrl(dataUrl?: string): boolean {
  if (!dataUrl || typeof dataUrl !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=\s]+$/i.test(dataUrl.trim());
}

export function buildBillingPrintHtml(
  billingDoc: BillingDocument,
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS,
  options: { autoPrint?: boolean } = {}
): string {
  const autoPrint = options.autoPrint !== false;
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
  const sellerCityLine = `${pro?.postalCode ?? garageSettings.postalCode ?? ''} ${pro?.city ?? garageSettings.city ?? ''}`.trim();
  const sellerSiret = (pro?.siret || garageSettings.siret || '').trim();
  const sellerVat = (pro?.vatNumber || garageSettings.vatNumber || '').trim();
  const sellerPhone = (pro?.phone || garageSettings.phone || '').trim();
  const sellerEmail = (pro?.email || garageSettings.email || '').trim();

  const docHeading =
    billingDoc.type === 'facture'
      ? 'FACTURE'
      : billingDoc.type === 'odr'
      ? 'ORDRE DE RÉPARATION'
      : 'DEVIS';

  const displayNum = billingDoc.docNumber?.trim() || '—';
  const vehicleTitle =
    billingDoc.vehicleLabel ||
    [billingDoc.vehicleMake, billingDoc.vehicleModel].filter(Boolean).join(' ') ||
    '—';
  const clientCityLine = [billingDoc.clientPostalCode, billingDoc.clientCity]
    .filter(Boolean)
    .join(' ');

  const lines = billingDoc.lines || [];
  const nonSivHt = Math.max(0, billingDoc.totalHt - billingDoc.sivTotal);
  const effectiveVatPct =
    nonSivHt > 0 && billingDoc.totalTva > 0
      ? ((billingDoc.totalTva / nonSivHt) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  const logoHtml = isSafeImageDataUrl(garageSettings.logoDataUrl)
    ? `<img src="${escapeHtml(garageSettings.logoDataUrl!.trim())}" alt="${escapeHtml(sellerName)}" class="logo" />`
    : `<div class="monogram">${escapeHtml(sellerName.slice(0, 2).toUpperCase())}</div>`;

  const rowsHtml =
    lines.length === 0
      ? `<tr><td colspan="9" class="empty-row">Aucune ligne enregistrée</td></tr>`
      : lines
          .map((line) => {
            const meta = getLineTypeMeta(line.type);
            const unitTtc = computeUnitTtcFromHt(line.unitPriceHt, line.vatRate);
            return `
              <tr>
                <td class="col-type" style="color:${meta.color}">${escapeHtml(meta.label)}</td>
                <td class="col-ref">${escapeHtml(line.ref || '')}</td>
                <td class="col-desc">${escapeHtml(line.designation || 'Prestation')}</td>
                <td class="num">${escapeHtml(formatFrNumber(line.qty))}</td>
                <td class="num">${escapeHtml(formatFrNumber(line.unitPriceHt))}</td>
                <td class="num">${escapeHtml(formatFrNumber(unitTtc))}</td>
                <td class="num muted">${line.discountPercent > 0 ? `${escapeHtml(String(line.discountPercent))}%` : '0%'}</td>
                <td class="num strong">${escapeHtml(formatEuro(line.totalHt))}</td>
                <td class="num ttc">${escapeHtml(formatEuro(line.totalTtc))}</td>
              </tr>
            `;
          })
          .join('');

  const signatureHtml = isSafeImageDataUrl(garageSettings.signatureDataUrl)
    ? `<div class="sig-box">
         <div class="section-label">CACHET / SIGNATURE</div>
         <img src="${escapeHtml(garageSettings.signatureDataUrl!.trim())}" alt="Signature" class="sig-img" />
       </div>`
    : '';

  const footerText = [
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

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(docHeading)} ${escapeHtml(displayNum)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      background: #f1f5f9;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.5;
    }
    .toolbar {
      max-width: 820px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary {
      background: #2563eb;
      border-color: #2563eb;
      color: #ffffff;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 36px 40px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 20px;
      border-bottom: 1px solid #e2e8f0;
    }
    .logo { max-height: 46px; max-width: 180px; object-fit: contain; margin-bottom: 8px; }
    .monogram {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 5px 12px;
      border-radius: 6px;
      background: #0f172a;
      color: #ffffff;
      font-weight: 900;
      font-size: 14px;
      margin-bottom: 8px;
    }
    .seller-name { font-size: 16px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-bottom: 3px; }
    .muted-line { font-size: 11px; color: #64748b; }
    .doc-meta { text-align: right; flex-shrink: 0; }
    .doc-title { font-size: 20px; font-weight: 800; text-transform: uppercase; color: #2563eb; }
    .doc-num { font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 4px; }
    .doc-date { font-size: 12px; color: #475569; margin-top: 2px; }
    .parties {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      padding: 22px 0;
    }
    .section-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #94a3b8;
      margin-bottom: 4px;
    }
    .party-title { font-size: 14px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    thead tr { background: #0f172a; color: #ffffff; }
    th {
      padding: 9px 7px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      text-align: left;
      white-space: nowrap;
    }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    tbody tr { border-bottom: 1px solid #e2e8f0; }
    td { padding: 9px 7px; font-size: 11px; vertical-align: middle; }
    td.col-type { font-size: 10px; font-weight: 700; text-transform: uppercase; white-space: nowrap; }
    td.col-ref { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #64748b; white-space: nowrap; }
    td.col-desc { color: #1e293b; font-weight: 500; }
    td.muted { color: #64748b; }
    td.strong { font-weight: 600; color: #1e293b; }
    td.ttc { font-weight: 700; color: #2563eb; }
    .empty-row { text-align: center; color: #94a3b8; font-style: italic; padding: 18px; }
    .totals-wrap { display: flex; justify-content: flex-end; padding-top: 22px; }
    .totals { width: 100%; max-width: 290px; }
    .tot-row { display: flex; justify-content: space-between; font-size: 12px; color: #64748b; margin-bottom: 5px; }
    .tot-row span:last-child { color: #1e293b; font-weight: 600; font-variant-numeric: tabular-nums; }
    .tot-final {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-top: 8px;
      padding-top: 9px;
      border-top: 2px solid #0f172a;
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
    }
    .tot-final span:last-child { font-size: 16px; color: #2563eb; font-variant-numeric: tabular-nums; }
    .extra-row { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; margin-top: 20px; }
    .notes-box { font-size: 11px; color: #475569; white-space: pre-wrap; max-width: 480px; }
    .sig-box { text-align: right; margin-left: auto; }
    .sig-img { max-height: 56px; object-fit: contain; }
    .footer {
      margin-top: 34px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      font-size: 10px;
      color: #94a3b8;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .sheet {
        max-width: none;
        border: none;
        border-radius: 0;
        box-shadow: none;
        padding: 0;
      }
      thead tr {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <button type="button" class="btn btn-primary" onclick="window.print()">Imprimer</button>
    <button type="button" class="btn" onclick="window.close()">Fermer</button>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        ${logoHtml}
        <div class="seller-name">${escapeHtml(sellerName)}</div>
        ${sellerStreet ? `<div class="muted-line">${escapeHtml(sellerStreet)}</div>` : ''}
        ${sellerCityLine ? `<div class="muted-line">${escapeHtml(sellerCityLine)}</div>` : ''}
        ${sellerPhone ? `<div class="muted-line">Tel : ${escapeHtml(sellerPhone)}</div>` : ''}
        ${sellerEmail ? `<div class="muted-line">${escapeHtml(sellerEmail)}</div>` : ''}
        ${
          sellerSiret
            ? `<div class="muted-line">SIRET : ${escapeHtml(sellerSiret)}${
                sellerVat ? ` · TVA : ${escapeHtml(sellerVat)}` : ''
              }</div>`
            : ''
        }
      </div>
      <div class="doc-meta">
        <div class="doc-title">${escapeHtml(docHeading)}</div>
        <div class="doc-num">N° ${escapeHtml(displayNum)}</div>
        <div class="doc-date">${escapeHtml(formatFrDate(billingDoc.issueDate))}</div>
      </div>
    </div>

    <div class="parties">
      <div>
        <div class="section-label">CLIENT</div>
        <div class="party-title">${escapeHtml(billingDoc.clientName || 'Client')}</div>
        ${billingDoc.clientAddress ? `<div class="muted-line">${escapeHtml(billingDoc.clientAddress)}</div>` : ''}
        ${clientCityLine ? `<div class="muted-line">${escapeHtml(clientCityLine)}</div>` : ''}
        ${billingDoc.clientSiret ? `<div class="muted-line">SIRET : ${escapeHtml(billingDoc.clientSiret)}</div>` : ''}
        ${
          billingDoc.clientPhone || billingDoc.clientEmail
            ? `<div class="muted-line">${escapeHtml(
                [billingDoc.clientPhone, billingDoc.clientEmail].filter(Boolean).join(' · ')
              )}</div>`
            : ''
        }
      </div>
      <div>
        <div class="section-label">VEHICULE</div>
        <div class="party-title">${escapeHtml(vehicleTitle)}</div>
        ${billingDoc.vehiclePlate ? `<div class="muted-line">Immat : <strong>${escapeHtml(billingDoc.vehiclePlate)}</strong></div>` : ''}
        ${billingDoc.vehicleMileage ? `<div class="muted-line">Kms : <strong>${escapeHtml(formatMileagePlain(billingDoc.vehicleMileage))}</strong></div>` : ''}
        ${billingDoc.vehicleVin ? `<div class="muted-line">VIN : ${escapeHtml(billingDoc.vehicleVin)}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>TYPE</th>
          <th>RÉF</th>
          <th>DÉSIGNATION</th>
          <th class="num">QTÉ</th>
          <th class="num">PU HT</th>
          <th class="num">PU TTC</th>
          <th class="num">REM%</th>
          <th class="num">TOTAL HT</th>
          <th class="num">TOTAL TTC</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals-wrap">
      <div class="totals">
        <div class="tot-row"><span>Total pieces HT</span><span>${escapeHtml(formatEuro(billingDoc.partsHt))}</span></div>
        <div class="tot-row"><span>Total MO HT${
          billingDoc.laborHt > 0 && billingDoc.appliedLaborRateHt
            ? ` (${escapeHtml(String(billingDoc.appliedLaborRateHt))}€/h)`
            : ''
        }</span><span>${escapeHtml(formatEuro(billingDoc.laborHt))}</span></div>
        ${
          billingDoc.forfaitsHt > 0
            ? `<div class="tot-row"><span>Total forfaits HT</span><span>${escapeHtml(formatEuro(billingDoc.forfaitsHt))}</span></div>`
            : ''
        }
        ${
          billingDoc.sivTotal > 0
            ? `<div class="tot-row"><span>Taxe carte grise (0% TVA)</span><span>${escapeHtml(formatEuro(billingDoc.sivTotal))}</span></div>`
            : ''
        }
        <div class="tot-row"><span>Total HT</span><span>${escapeHtml(formatEuro(billingDoc.totalHt))}</span></div>
        <div class="tot-row"><span>TVA ${escapeHtml(effectiveVatPct)}%</span><span>${escapeHtml(formatEuro(billingDoc.totalTva))}</span></div>
        <div class="tot-final"><span>Total TTC</span><span>${escapeHtml(formatEuro(billingDoc.totalTtc))}</span></div>
      </div>
    </div>

    ${
      billingDoc.notes || signatureHtml
        ? `<div class="extra-row">
             <div class="notes-box">${
               billingDoc.notes
                 ? `<div class="section-label">NOTES</div>${escapeHtml(billingDoc.notes)}`
                 : ''
             }</div>
             ${signatureHtml}
           </div>`
        : ''
    }

    <div class="footer">${escapeHtml(footerText)}</div>
  </div>
  ${
    autoPrint
      ? `<script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try { window.focus(); window.print(); } catch (e) {}
      }, 150);
    });
  </script>`
      : ''
  }
</body>
</html>`;
}
