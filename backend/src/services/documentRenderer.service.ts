export interface ContractTemplateData {
  contractNumber: string;
  bookingId: string;
  spaceTitle: string;
  spaceAddress: string;
  spaceDistrict: string;
  creatorName: string;
  creatorOrganization?: string;
  landlordName: string;
  landlordOrganization?: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
  isSigned: boolean;
  signedAt?: string;
}

export interface ReceiptTemplateData {
  receiptId: string;
  bookingId: string;
  contractNumber?: string;
  spaceTitle: string;
  spaceAddress: string;
  creatorName: string;
  landlordName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
  provider: string;
  paidAt: string;
}

export interface TaxReceipt730TemplateData {
  receiptNumber: string;
  fiscalYear: number;
  bookingId: string;
  contractNumber?: string;
  landlordName: string;
  landlordFiscalCode: string;
  creatorName: string;
  creatorFiscalCode: string;
  spaceTitle: string;
  spaceAddress: string;
  spaceDistrict: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  grossRentEur: number;
  platformCommissionEur: number;
  netLandlordIncomeEur: number;
  paidAt: string;
}

function escapeHtml(raw: string): string {
  const amp = String.fromCharCode(38);
  const lt = String.fromCharCode(60);
  const gt = String.fromCharCode(62);
  const quot = String.fromCharCode(34);
  return raw
    .replace(new RegExp(amp, "g"), `${amp}amp;`)
    .replace(new RegExp(lt, "g"), `${amp}lt;`)
    .replace(new RegExp(gt, "g"), `${amp}gt;`)
    .replace(new RegExp(quot, "g"), `${amp}quot;`);
}

function sanitizePdfText(raw: string): string {
  const withoutAccents = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const asciiChars: string[] = [];
  for (let i = 0; i < withoutAccents.length; i += 1) {
    const code = withoutAccents.charCodeAt(i);
    asciiChars.push(code >= 32 && code <= 126 ? withoutAccents[i] : " ");
  }
  return asciiChars
    .join("")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const allLines = [title, "------------------------------------------------------------", ...lines];
  const commands: string[] = ["BT", "/F1 11 Tf", "45 790 Td", "15 TL"];

  allLines.forEach((line, idx) => {
    const safe = sanitizePdfText(line);
    if (idx === 0) {
      commands.push(`(${safe}) Tj`);
    } else {
      commands.push(`T* (${safe}) Tj`);
    }
  });
  commands.push("ET");

  const streamContent = commands.join("\n");
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

export class DocumentRendererService {
  renderContractHtml(data: ContractTemplateData): string {
    const signatureBanner = data.isSigned
      ? `<p><strong>Stato Firma Simulata:</strong> ACCETTATO TELEMATICAMENTE il ${escapeHtml(data.signedAt ?? "")}</p>`
      : `<p><strong>Stato Firma Simulata:</strong> IN ATTESA DI ACCETTAZIONE DEL CREATORE</p>`;

    return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Contratto ${escapeHtml(data.contractNumber)}</title>
</head>
<body>
  <h1>CONTRATTO DI AFFITTO TEMPORANEO SIMULATO (FLASH LEASE 1–30 GIORNI)</h1>
  <p><strong>Numero Contratto:</strong> ${escapeHtml(data.contractNumber)} | <strong>Prenotazione:</strong> ${escapeHtml(data.bookingId)}</p>
  <hr />
  <h2>1. Parti Contraenti</h2>
  <p><strong>Proprietario (Locatore):</strong> ${escapeHtml(data.landlordName)}${data.landlordOrganization ? ` (${escapeHtml(data.landlordOrganization)})` : ""}</p>
  <p><strong>Creatore (Conduttore Temporaneo):</strong> ${escapeHtml(data.creatorName)}${data.creatorOrganization ? ` (${escapeHtml(data.creatorOrganization)})` : ""}</p>
  <h2>2. Oggetto e Durata (1–30 Giorni)</h2>
  <p><strong>Locale Commerciale / Spazio:</strong> ${escapeHtml(data.spaceTitle)} — ${escapeHtml(data.spaceAddress)} (${escapeHtml(data.spaceDistrict)}, Trento)</p>
  <p><strong>Periodo di Validità:</strong> dal ${escapeHtml(data.startDate)} al ${escapeHtml(data.endDate)} (${data.durationDays} giorni inclusi)</p>
  <h2>3. Corrispettivo Economico e Split-Fee Piattaforma TrentoViva</h2>
  <ul>
    <li>Canone base di locazione temporanea: EUR ${data.baseRentEur.toFixed(2)}</li>
    <li>Commissione servizio Creatore (+10%): EUR ${data.creatorFeeEur.toFixed(2)}</li>
    <li><strong>Totale complessivo a carico del Creatore: EUR ${data.totalChargedToCreatorEur.toFixed(2)}</strong></li>
    <li>Trattenuta piattaforma a carico del Proprietario (-5%): EUR ${data.landlordFeeEur.toFixed(2)}</li>
    <li>Netto stimato spettante al Proprietario: EUR ${data.netPayoutToLandlordEur.toFixed(2)}</li>
  </ul>
  <h2>4. Clausola di Simulazione Prototipale (RF-05)</h2>
  <p>Il presente documento costituisce un contratto simulato generato automaticamente dalla piattaforma TrentoViva a scopo dimostrativo e didattico. L\x27accettazione abilita il pagamento digitale simulato; la prenotazione diviene confermata esclusivamente al buon esito del pagamento.</p>
  ${signatureBanner}
</body>
</html>`;
  }

  renderContractPdf(data: ContractTemplateData): Buffer {
    return buildSimplePdfBuffer(
      `TRENTOVIVA - CONTRATTO DI AFFITTO TEMPORANEO SIMULATO (${data.contractNumber})`,
      [
        `Prenotazione ID: ${data.bookingId}`,
        `Proprietario: ${data.landlordName}`,
        `Creatore: ${data.creatorName}`,
        `Locale: ${data.spaceTitle} - ${data.spaceAddress} (${data.spaceDistrict})`,
        `Periodo: dal ${data.startDate} al ${data.endDate} (${data.durationDays} giorni)`,
        `Canone Base: EUR ${data.baseRentEur.toFixed(2)}`,
        `Commissione Creatore (+10%): EUR ${data.creatorFeeEur.toFixed(2)}`,
        `Totale Addebitato al Creatore: EUR ${data.totalChargedToCreatorEur.toFixed(2)}`,
        `Trattenuta Proprietario (-5%): EUR ${data.landlordFeeEur.toFixed(2)}`,
        `Netto Proprietario: EUR ${data.netPayoutToLandlordEur.toFixed(2)}`,
        `Stato Firma: ${data.isSigned ? `ACCETTATO (${data.signedAt ?? ""})` : "IN ATTESA DI ACCETTAZIONE"}`,
        "Nota: Documento simulato generato da TrentoViva (RF-05)."
      ]
    );
  }

  renderReceiptHtml(data: ReceiptTemplateData): string {
    return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Ricevuta ${escapeHtml(data.receiptId)}</title>
</head>
<body>
  <h1>RICEVUTA DI PAGAMENTO SIMULATO — TRENTOVIVA</h1>
  <p><strong>Codice Ricevuta:</strong> ${escapeHtml(data.receiptId)}</p>
  <p><strong>Prenotazione:</strong> ${escapeHtml(data.bookingId)}${data.contractNumber ? ` | <strong>Contratto:</strong> ${escapeHtml(data.contractNumber)}` : ""}</p>
  <p><strong>Data Pagamento:</strong> ${escapeHtml(data.paidAt)} | <strong>Gateway:</strong> ${escapeHtml(data.provider)}</p>
  <hr />
  <p><strong>Creatore Pagante:</strong> ${escapeHtml(data.creatorName)}</p>
  <p><strong>Proprietario Beneficiario:</strong> ${escapeHtml(data.landlordName)}</p>
  <p><strong>Locale Prenotato:</strong> ${escapeHtml(data.spaceTitle)} — ${escapeHtml(data.spaceAddress)}</p>
  <p><strong>Periodo Confermato:</strong> dal ${escapeHtml(data.startDate)} al ${escapeHtml(data.endDate)} (${data.durationDays} giorni)</p>
  <ul>
    <li>Canone base: EUR ${data.baseRentEur.toFixed(2)}</li>
    <li>Commissione servizio Creatore (+10%): EUR ${data.creatorFeeEur.toFixed(2)}</li>
    <li><strong>Totale Pagato: EUR ${data.totalChargedToCreatorEur.toFixed(2)}</strong></li>
  </ul>
</body>
</html>`;
  }

  renderReceiptPdf(data: ReceiptTemplateData): Buffer {
    return buildSimplePdfBuffer(
      `TRENTOVIVA - RICEVUTA DI PAGAMENTO SIMULATO (${data.receiptId})`,
      [
        `Prenotazione ID: ${data.bookingId}`,
        `Contratto: ${data.contractNumber ?? "N/D"}`,
        `Data Pagamento: ${data.paidAt} (${data.provider})`,
        `Creatore: ${data.creatorName}`,
        `Proprietario: ${data.landlordName}`,
        `Locale: ${data.spaceTitle} - ${data.spaceAddress}`,
        `Periodo Confermato: dal ${data.startDate} al ${data.endDate} (${data.durationDays} giorni)`,
        `Canone Base: EUR ${data.baseRentEur.toFixed(2)}`,
        `Commissione Creatore (+10%): EUR ${data.creatorFeeEur.toFixed(2)}`,
        `Totale Pagato dal Creatore: EUR ${data.totalChargedToCreatorEur.toFixed(2)}`
      ]
    );
  }

  renderTaxReceipt730Pdf(data: TaxReceipt730TemplateData): Buffer {
    return buildSimplePdfBuffer(
      `TRENTOVIVA - RICEVUTA FISCALE LOCAZIONE BREVE / MODELLO 730 (${data.receiptNumber})`,
      [
        `Anno Imposta di Riferimento: ${data.fiscalYear}`,
        `Prenotazione ID: ${data.bookingId} | Contratto: ${data.contractNumber ?? "N/D"}`,
        `Data Incasso: ${data.paidAt}`,
        `Locatore (Proprietario): ${data.landlordName} - CF/P.IVA: ${data.landlordFiscalCode}`,
        `Conduttore (Creatore): ${data.creatorName} - CF/P.IVA: ${data.creatorFiscalCode}`,
        `Immobile Locato: ${data.spaceTitle} - ${data.spaceAddress} (${data.spaceDistrict}, Trento)`,
        `Periodo Locazione Temporanea: dal ${data.startDate} al ${data.endDate} (${data.durationDays} giorni)`,
        `Canone Lordo Imponibile (Quadro B / RL): EUR ${data.grossRentEur.toFixed(2)}`,
        `Commissione Intermediazione Piattaforma (-5%): EUR ${data.platformCommissionEur.toFixed(2)}`,
        `Netto Liquidato al Proprietario: EUR ${data.netLandlordIncomeEur.toFixed(2)}`,
        "Attestazione riepilogativa utile ai fini dichiarativi Modello 730 / Redditi PF (RF-12)."
      ]
    );
  }
}
