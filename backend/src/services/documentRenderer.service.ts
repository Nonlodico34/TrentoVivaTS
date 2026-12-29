import crypto from "crypto";
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import { CREATOR_SERVICE_FEE_RATE, LANDLORD_PLATFORM_FEE_RATE } from "../constants/fees";

export interface ContractTemplateData {
  contractNumber: string;
  bookingId: string;
  spaceTitle: string;
  spaceAddress: string;
  spaceDistrict: string;
  creatorName: string;
  creatorOrganization?: string;
  creatorFiscalCode?: string;
  creatorVatNumber?: string;
  creatorAddress?: string;
  creatorCountry?: string;
  landlordName: string;
  landlordOrganization?: string;
  landlordFiscalCode?: string;
  landlordVatNumber?: string;
  landlordAddress?: string;
  landlordCountry?: string;
  transienceReason?: string;
  spaceCadastralData?: string;
  spaceIntendedUse?: string;
  spaceSetupHours?: string;
  spaceOpeningHours?: string;
  spaceHandoverHours?: string;
  spaceSecurityDepositEur?: number;
  spaceRcInsuranceRequired?: boolean;
  spaceRcInsuranceMinCoverageEur?: number;
  spaceUtilitiesIncluded?: boolean;
  spaceCancellationPenaltyPolicy?: string;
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
  signerIp?: string;
}

export interface ReceiptTemplateData {
  receiptId: string;
  bookingId: string;
  contractNumber?: string;
  spaceTitle: string;
  spaceAddress: string;
  creatorName: string;
  creatorOrganization?: string;
  landlordName: string;
  landlordOrganization?: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  baseRentEur: number;
  creatorFeeEur: number;
  /** Trattenuti lato proprietario: intenzionalmente non esposti nella ricevuta destinata al Creatore. */
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  /** Netto lato proprietario: intenzionalmente non esposto nella ricevuta destinata al Creatore. */
  netPayoutToLandlordEur: number;
  provider: string;
  paidAt: string;
}

export interface HandoverReportTemplateData {
  reportNumber: string;
  bookingId: string;
  contractNumber?: string;
  spaceTitle: string;
  spaceAddress: string;
  spaceDistrict: string;
  cadastralData?: string;
  intendedUse?: string;
  setupHours?: string;
  openingHours?: string;
  handoverHours?: string;
  securityDepositEur: number;
  utilitiesIncluded: boolean;
  landlordName: string;
  landlordOrganization?: string;
  creatorName: string;
  creatorOrganization?: string;
  startDate: string;
  endDate: string;
  durationDays: number;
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

type PdfDoc = InstanceType<typeof PDFDocument>;

const CREATOR_FEE_PCT = formatPercent(CREATOR_SERVICE_FEE_RATE);
const LANDLORD_FEE_PCT = formatPercent(LANDLORD_PLATFORM_FEE_RATE);
const BOLLO_THRESHOLD_EUR = 77.47;

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_MARGIN_X = 40;
const PAGE_MARGIN_TOP = 38;
const PAGE_MARGIN_BOTTOM = 46;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN_X * 2;
const MAX_CONTENT_Y = PAGE_HEIGHT - 54;

const COLORS = {
  primary: "#3B6666",
  primaryDark: "#2C4E4E",
  primaryLight: "#4D7E7E",
  primarySoft: "#E6EFEF",
  surfaceTint: "#EEF2F2",
  rowAlt: "#F6F9F9",
  white: "#FFFFFF",
  border: "#D0DADA",
  text: "#1E2424",
  muted: "#637070",
  success: "#236B43",
  successBg: "#E7F4EC",
  warning: "#9A6700",
  warningBg: "#FEF5E0",
  warningBorder: "#E5C67A",
  headerSubtitle: "#DCE8E8"
} as const;

const HTML_AMP = String.fromCharCode(38);
const htmlEntity = (name: string): string => `${HTML_AMP}${name};`;
const HTML_ESCAPE_MAP: Record<string, string> = {
  [HTML_AMP]: htmlEntity("amp"),
  [String.fromCharCode(60)]: htmlEntity("lt"),
  [String.fromCharCode(62)]: htmlEntity("gt"),
  [String.fromCharCode(34)]: htmlEntity("quot"),
  [String.fromCharCode(39)]: htmlEntity("#39")
};

let cachedLogoBuffer: Buffer | null | undefined;

function resolveLogoBuffer(): Buffer | null {
  if (cachedLogoBuffer !== undefined) {
    return cachedLogoBuffer;
  }
  const candidates = [
    path.resolve(__dirname, "../assets/logo_trento_viva.png"),
    path.resolve(process.cwd(), "src/assets/logo_trento_viva.png"),
    path.resolve(process.cwd(), "backend/src/assets/logo_trento_viva.png")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      cachedLogoBuffer = fs.readFileSync(candidate);
      return cachedLogoBuffer;
    }
  }
  cachedLogoBuffer = null;
  return null;
}

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

function formatPercent(rate: number): string {
  const pct = rate * 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1).replace(".", ",")}%`;
}

function formatEur(amount: number): string {
  const fixed = amount.toFixed(2);
  const [intPart, decPart] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `€ ${grouped},${decPart}`;
}

function formatFiscalCode(raw?: string): string {
  if (!raw || raw.trim() === "" || raw.trim().toUpperCase() === "NON_INDICATO") {
    return "Non indicato";
  }
  return raw.trim();
}

function formatDateIt(raw: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!match) return raw;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatDateTimeUtc(raw?: string): string {
  if (!raw) return "N/D";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const iso = parsed.toISOString();
  return `${formatDateIt(iso)} alle ${iso.slice(11, 19)} UTC`;
}

/**
 * Mantiene i caratteri supportati da WinAnsiEncoding (inclusi accenti italiani, €, –, —, °, «, », •, §)
 * e normalizza eventuali simboli/emoji esterni per evitare glifi corrotti nei font Type1 di PDFKit.
 */
function pdfText(raw: string): string {
  const replacements: Record<string, string> = {
    "\u2264": "<=",
    "\u2265": ">=",
    "\u2192": "->",
    "\u2713": "OK",
    "\u2714": "OK",
    "\u00A0": " "
  };
  let out = "";
  for (const ch of raw) {
    if (replacements[ch]) {
      out += replacements[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    const isAsciiPrintable = code >= 0x20 && code <= 0x7e;
    const isLatin1Printable = code >= 0xa1 && code <= 0xff;
    const isWinAnsiExtra =
      ch === "\u20AC" ||
      ch === "\u2013" ||
      ch === "\u2014" ||
      ch === "\u2018" ||
      ch === "\u2019" ||
      ch === "\u201C" ||
      ch === "\u201D" ||
      ch === "\u2022" ||
      ch === "\u2026";
    if (ch === "\n" || isAsciiPrintable || isLatin1Printable || isWinAnsiExtra) {
      out += ch;
    } else if (code < 0x20) {
      out += " ";
    } else {
      const stripped = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      out += /^[\x20-\x7e]+$/.test(stripped) ? stripped : " ";
    }
  }
  return out.replace(/[ \t]{2,}/g, " ").trim();
}

export function computeContractIntegrityHash(data: ContractTemplateData): string {
  const canonicalPayload = JSON.stringify({
    contractNumber: data.contractNumber,
    bookingId: data.bookingId,
    spaceTitle: data.spaceTitle,
    spaceAddress: data.spaceAddress,
    spaceDistrict: data.spaceDistrict,
    creatorName: data.creatorName,
    creatorOrganization: data.creatorOrganization ?? null,
    creatorFiscalCode: data.creatorFiscalCode ?? null,
    creatorVatNumber: data.creatorVatNumber ?? null,
    creatorAddress: data.creatorAddress ?? null,
    creatorCountry: data.creatorCountry ?? null,
    landlordName: data.landlordName,
    landlordOrganization: data.landlordOrganization ?? null,
    landlordFiscalCode: data.landlordFiscalCode ?? null,
    landlordVatNumber: data.landlordVatNumber ?? null,
    landlordAddress: data.landlordAddress ?? null,
    landlordCountry: data.landlordCountry ?? null,
    transienceReason: data.transienceReason ?? null,
    spaceCadastralData: data.spaceCadastralData ?? null,
    spaceIntendedUse: data.spaceIntendedUse ?? null,
    spaceSetupHours: data.spaceSetupHours ?? null,
    spaceOpeningHours: data.spaceOpeningHours ?? null,
    spaceHandoverHours: data.spaceHandoverHours ?? null,
    spaceSecurityDepositEur:
      data.spaceSecurityDepositEur !== undefined
        ? Number(data.spaceSecurityDepositEur.toFixed(2))
        : null,
    spaceRcInsuranceRequired: data.spaceRcInsuranceRequired ?? null,
    spaceRcInsuranceMinCoverageEur:
      data.spaceRcInsuranceMinCoverageEur !== undefined
        ? Number(data.spaceRcInsuranceMinCoverageEur.toFixed(2))
        : null,
    spaceUtilitiesIncluded: data.spaceUtilitiesIncluded ?? null,
    spaceCancellationPenaltyPolicy: data.spaceCancellationPenaltyPolicy ?? null,
    startDate: data.startDate,
    endDate: data.endDate,
    durationDays: data.durationDays,
    baseRentEur: Number(data.baseRentEur.toFixed(2)),
    creatorFeeEur: Number(data.creatorFeeEur.toFixed(2)),
    landlordFeeEur: Number(data.landlordFeeEur.toFixed(2)),
    totalChargedToCreatorEur: Number(data.totalChargedToCreatorEur.toFixed(2)),
    netPayoutToLandlordEur: Number(data.netPayoutToLandlordEur.toFixed(2)),
    isSigned: data.isSigned,
    signedAt: data.signedAt ?? null
  });
  return crypto.createHash("sha256").update(canonicalPayload, "utf8").digest("hex");
}

function drawAccentRoundedBox(
  doc: PdfDoc,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  bg: string,
  accent: string,
  borderColor: string
): void {
  doc.save();
  doc.roundedRect(x, y, width, height, radius).clip();
  doc.rect(x, y, width, height).fill(bg);
  doc.rect(x, y, 4, height).fill(accent);
  doc.restore();

  doc
    .save()
    .roundedRect(x, y, width, height, radius)
    .lineWidth(0.65)
    .stroke(borderColor)
    .restore();
}

function addRunningFooters(doc: PdfDoc, footerLeft: string): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    const footerY = PAGE_HEIGHT - 29;
    doc
      .save()
      .strokeColor(COLORS.border)
      .lineWidth(0.6)
      .moveTo(PAGE_MARGIN_X, footerY - 8)
      .lineTo(PAGE_WIDTH - PAGE_MARGIN_X, footerY - 8)
      .stroke()
      .restore();

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(pdfText(footerLeft), PAGE_MARGIN_X, footerY, {
        width: CONTENT_WIDTH - 96,
        lineBreak: false
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .fillColor(COLORS.primaryDark)
      .text(`Pagina ${i + 1} di ${range.count}`, PAGE_WIDTH - PAGE_MARGIN_X - 92, footerY, {
        width: 92,
        align: "right",
        lineBreak: false
      });

    doc.page.margins.bottom = prevBottom;
  }
}

async function renderPdfBuffer(
  draw: (doc: PdfDoc) => void,
  documentTitle: string,
  footerLeft: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      pdfVersion: "1.4",
      size: "A4",
      margins: {
        top: PAGE_MARGIN_TOP,
        bottom: PAGE_MARGIN_BOTTOM,
        left: PAGE_MARGIN_X,
        right: PAGE_MARGIN_X
      },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: pdfText(documentTitle),
        Author: "Trento Viva",
        Creator: "Trento Viva Document Engine (PDFKit)"
      }
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    try {
      draw(doc);
      addRunningFooters(doc, footerLeft);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function drawHeroBanner(
  doc: PdfDoc,
  options: {
    docTitle: string;
    subtitle: string;
    refLabel: string;
    refCode: string;
    badgeText: string;
    badgeBg: string;
    badgeColor: string;
  }
): number {
  const bannerHeight = 94;
  doc.save();
  doc.rect(0, 0, PAGE_WIDTH, bannerHeight).fill(COLORS.primary);
  doc.rect(0, bannerHeight, PAGE_WIDTH, 4).fill(COLORS.primaryDark);

  const logoBuf = resolveLogoBuffer();
  const frameX = PAGE_MARGIN_X;
  const frameY = 19;
  const frameSize = 56;
  doc.roundedRect(frameX, frameY, frameSize, frameSize, 10).fill(COLORS.white);
  if (logoBuf) {
    doc.image(logoBuf, frameX + 5, frameY + 5, {
      fit: [frameSize - 10, frameSize - 10],
      align: "center",
      valign: "center"
    });
  } else {
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(COLORS.primary)
      .text("TV", frameX, frameY + 19, { width: frameSize, align: "center", lineBreak: false });
  }
  doc.restore();

  const textX = frameX + frameSize + 15;
  const textWidth = 278;

  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(COLORS.white)
    .text("TRENTO VIVA", textX, 19, {
      width: textWidth,
      characterSpacing: 1.2,
      lineBreak: false
    });

  doc
    .font("Helvetica")
    .fontSize(7.6)
    .fillColor(COLORS.headerSubtitle)
    .text(pdfText(options.subtitle), textX, 38, {
      width: textWidth,
      lineBreak: false
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(COLORS.white)
    .text(pdfText(options.docTitle), textX, 55, {
      width: textWidth,
      lineBreak: false
    });

  const rightX = PAGE_WIDTH - PAGE_MARGIN_X - 150;
  const rightW = 150;

  doc
    .font("Helvetica")
    .fontSize(6.8)
    .fillColor(COLORS.headerSubtitle)
    .text(pdfText(options.refLabel), rightX, 22, {
      width: rightW,
      align: "right",
      characterSpacing: 0.6,
      lineBreak: false
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLORS.white)
    .text(pdfText(options.refCode), rightX, 32, {
      width: rightW,
      align: "right",
      lineBreak: false
    });

  doc.font("Helvetica-Bold").fontSize(7.2);
  const badgeText = pdfText(options.badgeText);
  const badgeW = Math.min(150, doc.widthOfString(badgeText) + 18);
  const badgeH = 18;
  const badgeX = PAGE_WIDTH - PAGE_MARGIN_X - badgeW;
  const badgeY = 54;
  doc.save().roundedRect(badgeX, badgeY, badgeW, badgeH, 9).fill(options.badgeBg).restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(7.2)
    .fillColor(options.badgeColor)
    .text(badgeText, badgeX, badgeY + 5.2, {
      width: badgeW,
      align: "center",
      lineBreak: false
    });

  return bannerHeight + 18;
}

function drawContinuationHeader(doc: PdfDoc, title: string, refCode: string): number {
  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(COLORS.primary)
    .text(`TRENTO VIVA  •  ${pdfText(title)}`, PAGE_MARGIN_X, 26, {
      width: CONTENT_WIDTH - 140,
      lineBreak: false
    });
  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(pdfText(refCode), PAGE_WIDTH - PAGE_MARGIN_X - 140, 26, {
      width: 140,
      align: "right",
      lineBreak: false
    });
  doc
    .save()
    .strokeColor(COLORS.primary)
    .lineWidth(1.2)
    .moveTo(PAGE_MARGIN_X, 41)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN_X, 41)
    .stroke()
    .restore();
  return 56;
}

function drawMetaStrip(doc: PdfDoc, y: number, items: Array<{ label: string; value: string }>): number {
  const height = 42;
  const gap = 8;
  const boxW = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;

  items.forEach((item, idx) => {
    const x = PAGE_MARGIN_X + idx * (boxW + gap);
    doc
      .save()
      .roundedRect(x, y, boxW, height, 6)
      .fillAndStroke(COLORS.surfaceTint, COLORS.border)
      .restore();
    doc
      .font("Helvetica-Bold")
      .fontSize(6.6)
      .fillColor(COLORS.muted)
      .text(pdfText(item.label.toUpperCase()), x + 9, y + 9, {
        width: boxW - 18,
        characterSpacing: 0.4,
        lineBreak: false
      });
    doc
      .font("Helvetica-Bold")
      .fontSize(8.4)
      .fillColor(COLORS.text)
      .text(pdfText(item.value), x + 9, y + 21, {
        width: boxW - 18,
        ellipsis: true,
        lineBreak: false
      });
  });

  return y + height;
}

function drawSectionHeading(doc: PdfDoc, y: number, indexLabel: string, title: string): number {
  doc
    .save()
    .roundedRect(PAGE_MARGIN_X, y + 1, 18, 16, 4)
    .fill(COLORS.primary)
    .restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(COLORS.white)
    .text(pdfText(indexLabel), PAGE_MARGIN_X, y + 4.5, {
      width: 18,
      align: "center",
      lineBreak: false
    });
  doc
    .font("Helvetica-Bold")
    .fontSize(10.2)
    .fillColor(COLORS.primaryDark)
    .text(pdfText(title.toUpperCase()), PAGE_MARGIN_X + 25, y + 3.8, {
      width: CONTENT_WIDTH - 25,
      characterSpacing: 0.3,
      lineBreak: false
    });
  doc
    .save()
    .strokeColor(COLORS.border)
    .lineWidth(0.8)
    .moveTo(PAGE_MARGIN_X, y + 21)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN_X, y + 21)
    .stroke()
    .restore();
  return y + 28;
}

interface PartyCardSpec {
  roleLabel: string;
  name: string;
  lines: Array<{ label: string; value: string }>;
}

function measurePartyCard(doc: PdfDoc, spec: PartyCardSpec, width: number): number {
  const innerW = width - 25;
  let h = 36;
  doc.font("Helvetica-Bold").fontSize(9.5);
  h += doc.heightOfString(pdfText(spec.name), { width: innerW });
  h += 6;
  doc.font("Helvetica-Bold").fontSize(8);
  for (const line of spec.lines) {
    const labelText = `${pdfText(`${line.label}:`)} `;
    const valueText = pdfText(line.value);
    h += doc.heightOfString(labelText + valueText, { width: innerW }) + 3.5;
  }
  return Math.max(78, h + 7);
}

function drawPartyCard(doc: PdfDoc, x: number, y: number, width: number, height: number, spec: PartyCardSpec): void {
  drawAccentRoundedBox(doc, x, y, width, height, 6, COLORS.rowAlt, COLORS.primary, COLORS.border);

  const innerX = x + 13;
  const innerW = width - 25;
  let curY = y + 10;

  doc
    .font("Helvetica-Bold")
    .fontSize(6.8)
    .fillColor(COLORS.primary)
    .text(pdfText(spec.roleLabel.toUpperCase()), innerX, curY, {
      width: innerW,
      characterSpacing: 0.5,
      lineBreak: false
    });
  curY += 12;

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(COLORS.text);
  const nameText = pdfText(spec.name);
  doc.text(nameText, innerX, curY, { width: innerW });
  curY += doc.heightOfString(nameText, { width: innerW }) + 5;

  for (const line of spec.lines) {
    const labelText = `${pdfText(`${line.label}:`)} `;
    const valueText = pdfText(line.value);
    doc.font("Helvetica-Bold").fontSize(8);
    const fullHeight = doc.heightOfString(labelText + valueText, { width: innerW });
    doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted);
    doc.text(labelText, innerX, curY, { width: innerW, continued: true });
    doc.font("Helvetica-Bold").fillColor(COLORS.text).text(valueText, { width: innerW });
    curY += fullHeight + 3.5;
  }
}

function drawTwoColumnParties(doc: PdfDoc, y: number, left: PartyCardSpec, right: PartyCardSpec): number {
  const gap = 12;
  const colW = (CONTENT_WIDTH - gap) / 2;
  const h = Math.max(measurePartyCard(doc, left, colW), measurePartyCard(doc, right, colW));
  drawPartyCard(doc, PAGE_MARGIN_X, y, colW, h, left);
  drawPartyCard(doc, PAGE_MARGIN_X + colW + gap, y, colW, h, right);
  return y + h;
}

function drawDetailCard(
  doc: PdfDoc,
  y: number,
  rows: Array<{ label: string; value: string }>
): number {
  const padX = 14;
  const padY = 10;
  const labelW = 140;
  const valW = CONTENT_WIDTH - padX * 2 - labelW;

  let bodyH = 0;
  doc.font("Helvetica").fontSize(8.5);
  const heights = rows.map((r) => {
    const h = Math.max(13, doc.heightOfString(pdfText(r.value), { width: valW }));
    bodyH += h + 5;
    return h;
  });
  const totalH = padY * 2 + bodyH - 5;

  doc
    .save()
    .roundedRect(PAGE_MARGIN_X, y, CONTENT_WIDTH, totalH, 6)
    .fillAndStroke(COLORS.white, COLORS.border)
    .restore();

  let curY = y + padY;
  rows.forEach((row, idx) => {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(pdfText(row.label), PAGE_MARGIN_X + padX, curY, {
        width: labelW - 8,
        lineBreak: false
      });
    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor(COLORS.text)
      .text(pdfText(row.value), PAGE_MARGIN_X + padX + labelW, curY, {
        width: valW
      });
    curY += heights[idx] + 5;
  });

  return y + totalH;
}

interface MoneyRow {
  label: string;
  sublabel?: string;
  amount: string;
  tone?: "normal" | "total" | "success";
}

function drawMoneyTable(
  doc: PdfDoc,
  y: number,
  headerLeft: string,
  headerRight: string,
  rows: MoneyRow[]
): number {
  const headerH = 24;
  doc
    .save()
    .roundedRect(PAGE_MARGIN_X, y, CONTENT_WIDTH, headerH, 5)
    .fill(COLORS.primaryDark)
    .restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(7.6)
    .fillColor(COLORS.white)
    .text(pdfText(headerLeft.toUpperCase()), PAGE_MARGIN_X + 12, y + 8, {
      width: CONTENT_WIDTH - 140,
      characterSpacing: 0.4,
      lineBreak: false
    })
    .text(pdfText(headerRight.toUpperCase()), PAGE_WIDTH - PAGE_MARGIN_X - 130, y + 8, {
      width: 118,
      align: "right",
      characterSpacing: 0.4,
      lineBreak: false
    });

  let curY = y + headerH;
  rows.forEach((row, idx) => {
    const isTotal = row.tone === "total";
    const isSuccess = row.tone === "success";
    const rowH = row.sublabel ? 30 : 24;
    const bg = isTotal
      ? COLORS.primarySoft
      : isSuccess
        ? COLORS.successBg
        : idx % 2 === 1
          ? COLORS.rowAlt
          : COLORS.white;

    doc
      .save()
      .rect(PAGE_MARGIN_X, curY, CONTENT_WIDTH, rowH)
      .fill(bg)
      .strokeColor(isTotal ? COLORS.primary : isSuccess ? COLORS.success : COLORS.border)
      .lineWidth(isTotal || isSuccess ? 0.9 : 0.5)
      .moveTo(PAGE_MARGIN_X, curY + rowH)
      .lineTo(PAGE_WIDTH - PAGE_MARGIN_X, curY + rowH)
      .stroke()
      .restore();

    const textColor = isTotal ? COLORS.primaryDark : isSuccess ? COLORS.success : COLORS.text;
    const fontName = isTotal || isSuccess ? "Helvetica-Bold" : "Helvetica";
    const fontSize = isTotal || isSuccess ? 9.1 : 8.5;
    const labelY = row.sublabel ? curY + 5 : curY + (rowH - fontSize) / 2;

    doc
      .font(fontName)
      .fontSize(fontSize)
      .fillColor(textColor)
      .text(pdfText(row.label), PAGE_MARGIN_X + 12, labelY, {
        width: CONTENT_WIDTH - 142,
        lineBreak: false
      });

    if (row.sublabel) {
      doc
        .font("Helvetica")
        .fontSize(7.1)
        .fillColor(COLORS.muted)
        .text(pdfText(row.sublabel), PAGE_MARGIN_X + 12, curY + 17, {
          width: CONTENT_WIDTH - 142,
          lineBreak: false
        });
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(fontSize)
      .fillColor(textColor)
      .text(pdfText(row.amount), PAGE_WIDTH - PAGE_MARGIN_X - 130, curY + (rowH - fontSize) / 2, {
        width: 118,
        align: "right",
        lineBreak: false
      });

    curY += rowH;
  });

  doc
    .save()
    .strokeColor(COLORS.border)
    .lineWidth(0.5)
    .moveTo(PAGE_MARGIN_X, y + headerH)
    .lineTo(PAGE_MARGIN_X, curY)
    .moveTo(PAGE_WIDTH - PAGE_MARGIN_X, y + headerH)
    .lineTo(PAGE_WIDTH - PAGE_MARGIN_X, curY)
    .stroke()
    .restore();

  return curY;
}

function drawCalloutBox(
  doc: PdfDoc,
  y: number,
  options: {
    title: string;
    body: string;
    bg: string;
    accent: string;
    borderColor: string;
    titleColor: string;
    fontSize?: number;
  }
): number {
  const fontSize = options.fontSize ?? 7.9;
  const innerX = PAGE_MARGIN_X + 14;
  const innerW = CONTENT_WIDTH - 26;

  doc.font("Helvetica").fontSize(fontSize);
  const bodyText = pdfText(options.body);
  const bodyH = doc.heightOfString(bodyText, { width: innerW, lineGap: 1.9 });
  const totalH = 24 + bodyH + 9;

  drawAccentRoundedBox(
    doc,
    PAGE_MARGIN_X,
    y,
    CONTENT_WIDTH,
    totalH,
    6,
    options.bg,
    options.accent,
    options.borderColor
  );

  doc
    .font("Helvetica-Bold")
    .fontSize(8.2)
    .fillColor(options.titleColor)
    .text(pdfText(options.title), innerX, y + 8, { width: innerW, lineBreak: false });

  doc
    .font("Helvetica")
    .fontSize(fontSize)
    .fillColor(COLORS.text)
    .text(bodyText, innerX, y + 21, { width: innerW, lineGap: 1.9 });

  return y + totalH;
}

function ensureSpace(doc: PdfDoc, curY: number, neededHeight: number, title: string, refCode: string): number {
  if (curY + neededHeight > MAX_CONTENT_Y) {
    doc.addPage();
    return drawContinuationHeader(doc, title, refCode);
  }
  return curY;
}

function drawClauseBlock(
  doc: PdfDoc,
  y: number,
  title: string,
  body: string,
  contTitle: string,
  refCode: string
): number {
  const safeBody = pdfText(body);
  doc.font("Helvetica").fontSize(8.2);
  const bodyH = doc.heightOfString(safeBody, { width: CONTENT_WIDTH - 12, lineGap: 2 });
  const needed = 16 + bodyH + 10;
  const startY = ensureSpace(doc, y, needed, contTitle, refCode);

  doc
    .save()
    .rect(PAGE_MARGIN_X, startY + 2, 2.5, 10.5)
    .fill(COLORS.primary)
    .restore();

  doc
    .font("Helvetica-Bold")
    .fontSize(8.7)
    .fillColor(COLORS.primaryDark)
    .text(pdfText(title), PAGE_MARGIN_X + 8, startY, {
      width: CONTENT_WIDTH - 8,
      lineBreak: false
    });

  doc
    .font("Helvetica")
    .fontSize(8.2)
    .fillColor(COLORS.text)
    .text(safeBody, PAGE_MARGIN_X + 8, startY + 14, {
      width: CONTENT_WIDTH - 12,
      lineGap: 2,
      align: "justify"
    });

  return startY + 14 + bodyH + 10;
}

function buildSharedHtmlStyles(): string {
  return `<style>
    :root {
      --tv-primary: ${COLORS.primary};
      --tv-primary-dark: ${COLORS.primaryDark};
      --tv-tint: ${COLORS.surfaceTint};
      --tv-alt: ${COLORS.rowAlt};
      --tv-border: ${COLORS.border};
      --tv-text: ${COLORS.text};
      --tv-muted: ${COLORS.muted};
      --tv-success: ${COLORS.success};
      --tv-success-bg: ${COLORS.successBg};
      --tv-warning: ${COLORS.warning};
      --tv-warning-bg: ${COLORS.warningBg};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: var(--tv-tint);
      color: var(--tv-text);
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    .doc-sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #fff;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--tv-border);
      box-shadow: 0 8px 24px rgba(16, 24, 40, 0.08);
    }
    .doc-header {
      background: var(--tv-primary);
      border-bottom: 4px solid var(--tv-primary-dark);
      color: #fff;
      padding: 24px 28px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .doc-brand { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.85; margin: 0 0 4px; }
    .doc-header h1 { font-size: 20px; margin: 0; line-height: 1.25; }
    .doc-meta-ref { text-align: right; white-space: nowrap; }
    .doc-badge {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .doc-badge--ok { background: var(--tv-success-bg); color: var(--tv-success); }
    .doc-badge--warn { background: var(--tv-warning-bg); color: var(--tv-warning); }
    .doc-body { padding: 24px 28px; }
    h2 {
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tv-primary-dark);
      border-bottom: 1px solid var(--tv-border);
      padding-bottom: 6px;
      margin: 22px 0 12px;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .card {
      background: var(--tv-alt);
      border: 1px solid var(--tv-border);
      border-left: 4px solid var(--tv-primary);
      border-radius: 8px;
      padding: 12px 14px;
    }
    .card p { margin: 4px 0; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13.5px; }
    th {
      background: var(--tv-primary-dark);
      color: #fff;
      text-align: left;
      padding: 9px 12px;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    th:last-child, td:last-child { text-align: right; }
    td { padding: 9px 12px; border-bottom: 1px solid var(--tv-border); }
    tr.row-alt td { background: var(--tv-alt); }
    tr.row-total td { background: #E6EFEF; font-weight: 700; color: var(--tv-primary-dark); border-top: 1px solid var(--tv-primary); }
    tr.row-success td { background: var(--tv-success-bg); font-weight: 700; color: var(--tv-success); }
    .callout {
      margin-top: 16px;
      padding: 12px 14px;
      border-radius: 8px;
      background: var(--tv-alt);
      border: 1px solid var(--tv-border);
      border-left: 4px solid var(--tv-primary);
      font-size: 12.5px;
    }
    .clauses p { font-size: 12.5px; margin: 8px 0; text-align: justify; }
    .hash-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; word-break: break-all; }
    .doc-footer {
      padding: 14px 28px;
      border-top: 1px solid var(--tv-border);
      background: var(--tv-alt);
      font-size: 11.5px;
      color: var(--tv-muted);
    }
    @media print {
      body { background: #fff; padding: 0; }
      .doc-sheet { box-shadow: none; border: none; max-width: 100%; border-radius: 0; }
      @page { size: A4; margin: 12mm; }
    }
  </style>`;
}

export class DocumentRendererService {
  renderContractHtml(data: ContractTemplateData): string {
    const integrityHash = computeContractIntegrityHash(data);
    const badgeClass = data.isSigned ? "doc-badge--ok" : "doc-badge--warn";
    const badgeText = data.isSigned ? "FIRMA ACCETTATA" : "IN ATTESA DI FIRMA";
    const signatureBanner = data.isSigned
      ? `<p><strong>Stato Firma Simulata:</strong> ACCETTATO TELEMATICAMENTE il ${escapeHtml(formatDateTimeUtc(data.signedAt))}${data.signerIp ? ` (IP: ${escapeHtml(data.signerIp)})` : ""}</p>`
      : `<p><strong>Stato Firma Simulata:</strong> IN ATTESA DI ACCETTAZIONE DEL CREATORE</p>`;

    return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Contratto ${escapeHtml(data.contractNumber)} — Trento Viva</title>
  ${buildSharedHtmlStyles()}
</head>
<body>
  <article class="doc-sheet">
    <header class="doc-header">
      <div>
        <p class="doc-brand">Trento Viva — Temporary Store ${htmlEntity("amp")} Pop-Up</p>
        <h1>CONTRATTO DI AFFITTO TEMPORANEO SIMULATO</h1>
        <p style="margin:6px 0 0;font-size:12px;opacity:.9;">Flash Lease 1–30 giorni • Comune di Trento</p>
      </div>
      <div class="doc-meta-ref">
        <div style="font-size:11px;opacity:.85;">N. CONTRATTO</div>
        <div style="font-weight:700;font-size:14px;">${escapeHtml(data.contractNumber)}</div>
        <span class="doc-badge ${badgeClass}">${badgeText}</span>
      </div>
    </header>
    <div class="doc-body">
      <p style="margin-top:0;font-size:13px;color:var(--tv-muted);">
        <strong>Prenotazione:</strong> ${escapeHtml(data.bookingId)} |
        <strong>Periodo:</strong> dal ${escapeHtml(formatDateIt(data.startDate))} al ${escapeHtml(formatDateIt(data.endDate))} (${data.durationDays} giorni inclusi)
      </p>

      <h2>1. Parti Contraenti</h2>
      <div class="grid-2">
        <div class="card">
          <p style="font-size:11px;font-weight:700;color:var(--tv-primary);text-transform:uppercase;">Locatore (Proprietario)</p>
          <p><strong>${escapeHtml(data.landlordName)}</strong></p>
          ${data.landlordOrganization ? `<p>Organizzazione: ${escapeHtml(data.landlordOrganization)}</p>` : ""}
          <p>CF / P.IVA: ${escapeHtml(formatFiscalCode(data.landlordFiscalCode))}</p>
          ${data.landlordVatNumber && data.landlordVatNumber !== data.landlordFiscalCode ? `<p>Partita IVA: ${escapeHtml(data.landlordVatNumber)}</p>` : ""}
          ${data.landlordAddress ? `<p>Residenza / Sede legale: ${escapeHtml(data.landlordAddress)}${data.landlordCountry ? ` (${escapeHtml(data.landlordCountry)})` : ""}</p>` : ""}
        </div>
        <div class="card">
          <p style="font-size:11px;font-weight:700;color:var(--tv-primary);text-transform:uppercase;">Conduttore (Creatore Temporaneo)</p>
          <p><strong>${escapeHtml(data.creatorName)}</strong></p>
          ${data.creatorOrganization ? `<p>Organizzazione: ${escapeHtml(data.creatorOrganization)}</p>` : ""}
          <p>CF / P.IVA: ${escapeHtml(formatFiscalCode(data.creatorFiscalCode))}</p>
          ${data.creatorVatNumber && data.creatorVatNumber !== data.creatorFiscalCode ? `<p>Partita IVA: ${escapeHtml(data.creatorVatNumber)}</p>` : ""}
          ${data.creatorAddress ? `<p>Residenza / Sede legale: ${escapeHtml(data.creatorAddress)}${data.creatorCountry ? ` (${escapeHtml(data.creatorCountry)})` : ""}</p>` : ""}
        </div>
      </div>

      <h2>2. Oggetto e Durata (1–30 Giorni)</h2>
      <div class="card">
        <p><strong>Locale Commerciale / Spazio:</strong> ${escapeHtml(data.spaceTitle)} — ${escapeHtml(data.spaceAddress)} (${escapeHtml(data.spaceDistrict)}, Trento)</p>
        ${data.spaceCadastralData ? `<p><strong>Estremi catastali:</strong> ${escapeHtml(data.spaceCadastralData)}</p>` : ""}
        <p><strong>Periodo di Validità:</strong> dal ${escapeHtml(formatDateIt(data.startDate))} al ${escapeHtml(formatDateIt(data.endDate))} (${data.durationDays} giorni inclusi)</p>
        <p><strong>Destinazione d'uso:</strong> ${escapeHtml(data.spaceIntendedUse || "utilizzo commerciale temporaneo / pop-up store / esposizione transitoria senza sublocazione")}.</p>
        ${data.transienceReason ? `<p><strong>Esigenza di transitorietà (L. 392/1978):</strong> ${escapeHtml(data.transienceReason)}</p>` : ""}
        ${(data.spaceSetupHours || data.spaceOpeningHours || data.spaceHandoverHours) ? `<p><strong>Orari operativi:</strong> ${[
          data.spaceSetupHours ? `Allestimento: ${escapeHtml(data.spaceSetupHours)}` : "",
          data.spaceOpeningHours ? `Apertura al pubblico: ${escapeHtml(data.spaceOpeningHours)}` : "",
          data.spaceHandoverHours ? `Riconsegna chiavi: ${escapeHtml(data.spaceHandoverHours)}` : ""
        ].filter(Boolean).join(" • ")}</p>` : ""}
      </div>

      <h2>3. Corrispettivo Economico e Split-Fee Piattaforma Trento Viva</h2>
      <table>
        <thead>
          <tr><th>Voce economica</th><th>Importo</th></tr>
        </thead>
        <tbody>
          <tr><td>Canone base di locazione temporanea</td><td>${escapeHtml(formatEur(data.baseRentEur))}</td></tr>
          <tr class="row-alt"><td>Commissione servizio Creatore (+${escapeHtml(CREATOR_FEE_PCT)})</td><td>${escapeHtml(formatEur(data.creatorFeeEur))}</td></tr>
          <tr class="row-total"><td>Totale complessivo a carico del Creatore</td><td>${escapeHtml(formatEur(data.totalChargedToCreatorEur))}</td></tr>
          <tr><td>Trattenuta piattaforma a carico del Proprietario (-${escapeHtml(LANDLORD_FEE_PCT)})</td><td>-${escapeHtml(formatEur(data.landlordFeeEur))}</td></tr>
          <tr class="row-success"><td>Netto stimato spettante al Proprietario</td><td>${escapeHtml(formatEur(data.netPayoutToLandlordEur))}</td></tr>
        </tbody>
      </table>
      <div class="card" style="margin-top:10px;">
        <p><strong>Deposito cauzionale:</strong> ${data.spaceSecurityDepositEur && data.spaceSecurityDepositEur > 0 ? `${escapeHtml(formatEur(data.spaceSecurityDepositEur))} (regolato direttamente tra le parti alla consegna chiavi)` : "Non previsto (EUR 0,00)"}</p>
        <p><strong>Utenze e spese accessorie:</strong> ${data.spaceUtilitiesIncluded === false ? "Escluse dal canone (a carico del Conduttore secondo consumi o accordi scritti)" : "Incluse nel canone di locazione temporanea"}</p>
        <p><strong>Polizza RC responsabilità civile:</strong> ${data.spaceRcInsuranceRequired ? `Obbligatoria a carico del Conduttore${data.spaceRcInsuranceMinCoverageEur && data.spaceRcInsuranceMinCoverageEur > 0 ? ` (massimale minimo: ${escapeHtml(formatEur(data.spaceRcInsuranceMinCoverageEur))})` : ""}` : "Non obbligatoria (consigliata per attività aperte al pubblico)"}</p>
        ${data.spaceCancellationPenaltyPolicy ? `<p><strong>Penali di cancellazione:</strong> ${escapeHtml(data.spaceCancellationPenaltyPolicy)}</p>` : ""}
      </div>

      <h2>4. Clausole Generali e Condizioni</h2>
      <div class="clauses">
        <p><strong>4.1 Natura transitoria e durata (L. 392/1978):</strong> la presente locazione ha natura strettamente transitoria e commerciale per il periodo indicato in epigrafe, non superiore a 30 giorni.${data.transienceReason ? ` Esigenza transitoria dichiarata dal Conduttore: "${escapeHtml(data.transienceReason)}".` : ""} Ai sensi degli artt. 27, 28, 35 e 41 della L. 392/1978 sono espressamente esclusi il rinnovo tacito nonché eventuali diritti di prelazione o riscatto.</p>
        <p><strong>4.2 Registrazione fiscale (DPR 131/1986):</strong> le scritture private non autenticate di durata complessiva non superiore a 30 giorni nell'anno solare tra le medesime parti sono soggette a registrazione solo in caso d'uso (Tariffa, Parte II, art. 2-bis). In caso di superamento di tale soglia cumulativa annua, gli obblighi di registrazione restano a carico delle parti nei termini di legge.</p>
        <p><strong>4.3 Adempimenti amministrativi (Comune di Trento):</strong> gli oneri abilitativi connessi all'esercizio dell'attività temporanea (incluse eventuale SCIA SUAP e, per il settore alimentare, notifica sanitaria APSS) restano ad esclusivo carico del Conduttore.</p>
        <p><strong>4.4 Attestazione energetica (APE):</strong> in ragione della durata complessiva non superiore a 30 giorni, la presente locazione è esonerata dagli obblighi di consegna e allegazione dell'Attestato di Prestazione Energetica (art. 6 D.Lgs. 192/2005).</p>
        <p><strong>4.5 Sublocazione, cauzione, polizza RC, custodia e riconsegna:</strong> è vietata la sublocazione senza consenso scritto del Locatore. ${data.spaceSecurityDepositEur && data.spaceSecurityDepositEur > 0 ? `Il deposito cauzionale di ${escapeHtml(formatEur(data.spaceSecurityDepositEur))} garantisce eventuali danni eccedenti la normale usura ed è restituito al verbale di riconsegna.` : "Il Conduttore risponde dei danni eccedenti la normale usura."} ${data.spaceRcInsuranceRequired ? `È richiesta idonea polizza RC attiva per l'intera durata${data.spaceRcInsuranceMinCoverageEur && data.spaceRcInsuranceMinCoverageEur > 0 ? ` (massimale minimo ${escapeHtml(formatEur(data.spaceRcInsuranceMinCoverageEur))})` : ""}.` : ""}${data.spaceCancellationPenaltyPolicy ? ` Condizioni di cancellazione: ${escapeHtml(data.spaceCancellationPenaltyPolicy)}.` : ""}</p>
        <p><strong>4.6 Clausola di Simulazione Prototipale (RF-05):</strong> il presente documento è generato automaticamente da Trento Viva in modalità dimostrativa. L'accettazione abilita il pagamento digitale simulato; la prenotazione diviene confermata esclusivamente al buon esito della transazione.</p>
      </div>

      <div class="callout">
        ${signatureBanner}
        <p style="margin:6px 0 0;"><strong>Digest Integrità (SHA-256):</strong> <span class="hash-code">${integrityHash}</span></p>
      </div>
    </div>
    <footer class="doc-footer">
      Trento Viva — Documento contrattuale prototipale (${escapeHtml(data.contractNumber)}) • Comune di Trento.
    </footer>
  </article>
</body>
</html>`;
  }

  async renderContractPdf(data: ContractTemplateData): Promise<Buffer> {
    const integrityHash = computeContractIntegrityHash(data);
    const contTitle = `Contratto di Affitto Temporaneo (${data.contractNumber})`;

    return renderPdfBuffer(
      (doc) => {
        // === PAGINA 1: RIEPILOGO ESECUTIVO, PARTI, LOCALE E TABELLA ECONOMICA ===
        let y = drawHeroBanner(doc, {
          docTitle: "CONTRATTO DI AFFITTO TEMPORANEO",
          subtitle: "Piattaforma Civica Temporary Store & Pop-Up • Comune di Trento",
          refLabel: "N. CONTRATTO",
          refCode: data.contractNumber,
          badgeText: data.isSigned ? "FIRMA ACCETTATA" : "IN ATTESA FIRMA",
          badgeBg: data.isSigned ? COLORS.successBg : COLORS.warningBg,
          badgeColor: data.isSigned ? COLORS.success : COLORS.warning
        });

        y = drawMetaStrip(doc, y, [
          { label: "Prenotazione", value: data.bookingId.slice(-10).toUpperCase() },
          { label: "Dal", value: formatDateIt(data.startDate) },
          { label: "Al", value: formatDateIt(data.endDate) },
          { label: "Durata", value: `${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"}` }
        ]);
        y += 18;

        y = drawSectionHeading(doc, y, "1", "Parti Contraenti");
        y = drawTwoColumnParties(
          doc,
          y,
          {
            roleLabel: "Locatore (Proprietario)",
            name: data.landlordName,
            lines: [
              ...(data.landlordOrganization
                ? [{ label: "Organizzazione", value: data.landlordOrganization }]
                : []),
              { label: "CF / P.IVA", value: formatFiscalCode(data.landlordFiscalCode) },
              ...(data.landlordVatNumber && data.landlordVatNumber !== data.landlordFiscalCode
                ? [{ label: "Partita IVA", value: data.landlordVatNumber }]
                : []),
              ...(data.landlordAddress
                ? [
                    {
                      label: "Residenza / Sede",
                      value: `${data.landlordAddress}${data.landlordCountry ? ` (${data.landlordCountry})` : ""}`
                    }
                  ]
                : []),
              { label: "Qualifica", value: "Proprietario del locale" }
            ]
          },
          {
            roleLabel: "Conduttore (Creatore Temporaneo)",
            name: data.creatorName,
            lines: [
              ...(data.creatorOrganization
                ? [{ label: "Organizzazione", value: data.creatorOrganization }]
                : []),
              { label: "CF / P.IVA", value: formatFiscalCode(data.creatorFiscalCode) },
              ...(data.creatorVatNumber && data.creatorVatNumber !== data.creatorFiscalCode
                ? [{ label: "Partita IVA", value: data.creatorVatNumber }]
                : []),
              ...(data.creatorAddress
                ? [
                    {
                      label: "Residenza / Sede",
                      value: `${data.creatorAddress}${data.creatorCountry ? ` (${data.creatorCountry})` : ""}`
                    }
                  ]
                : []),
              { label: "Qualifica", value: "Conduttore temporaneo" }
            ]
          }
        );
        y += 16;

        y = ensureSpace(doc, y, 160, contTitle, data.contractNumber);
        y = drawSectionHeading(doc, y, "2", "Oggetto della Locazione e Durata");
        y = drawDetailCard(doc, y, [
          { label: "Locale / Spazio", value: data.spaceTitle },
          { label: "Indirizzo", value: `${data.spaceAddress} (${data.spaceDistrict}, Trento)` },
          ...(data.spaceCadastralData
            ? [{ label: "Estremi catastali", value: data.spaceCadastralData }]
            : []),
          {
            label: "Periodo di validità",
            value: `Dal ${formatDateIt(data.startDate)} al ${formatDateIt(data.endDate)} (${data.durationDays} ${data.durationDays === 1 ? "giorno incluso" : "giorni inclusi"})`
          },
          {
            label: "Destinazione d'uso",
            value:
              data.spaceIntendedUse ||
              "Attività commerciale temporanea / pop-up store / esposizione transitoria"
          },
          ...(data.transienceReason
            ? [{ label: "Transitorietà (L. 392/78)", value: data.transienceReason }]
            : []),
          ...(data.spaceSetupHours || data.spaceOpeningHours || data.spaceHandoverHours
            ? [
                {
                  label: "Orari operativi",
                  value: [
                    data.spaceSetupHours ? `Allestimento: ${data.spaceSetupHours}` : "",
                    data.spaceOpeningHours ? `Apertura: ${data.spaceOpeningHours}` : "",
                    data.spaceHandoverHours ? `Riconsegna: ${data.spaceHandoverHours}` : ""
                  ]
                    .filter(Boolean)
                    .join("  |  ")
                }
              ]
            : [])
        ]);
        y += 16;

        y = ensureSpace(doc, y, 220, contTitle, data.contractNumber);
        y = drawSectionHeading(doc, y, "3", "Corrispettivo Economico e Split-Fee Trento Viva");
        y = drawMoneyTable(doc, y, "Voce economica", "Importo", [
          {
            label: "Canone base di locazione temporanea",
            sublabel: `${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"} di occupazione spazio commerciale`,
            amount: formatEur(data.baseRentEur)
          },
          {
            label: `Commissione servizio Creatore (+${CREATOR_FEE_PCT})`,
            sublabel: "Intermediazione digitale, gestione contratto e pagamenti",
            amount: formatEur(data.creatorFeeEur)
          },
          {
            label: "Totale complessivo a carico del Creatore",
            amount: formatEur(data.totalChargedToCreatorEur),
            tone: "total"
          },
          {
            label: `Trattenuta piattaforma a carico del Proprietario (-${LANDLORD_FEE_PCT})`,
            sublabel: "Applicata sul canone base alla liquidazione",
            amount: `-${formatEur(data.landlordFeeEur)}`
          },
          {
            label: "Netto stimato spettante al Proprietario",
            amount: formatEur(data.netPayoutToLandlordEur),
            tone: "success"
          }
        ]);
        y += 16;

        y = ensureSpace(doc, y, 90, contTitle, data.contractNumber);
        drawCalloutBox(doc, y, {
          title: "Nota sulla validità del documento",
          body:
            "Documento contrattuale generato in modalità simulata dalla piattaforma Trento Viva (RF-05). L'accettazione telematica abilita la fase di pagamento; il contratto diviene efficace esclusivamente al buon esito della transazione.",
          bg: COLORS.surfaceTint,
          accent: COLORS.primary,
          borderColor: COLORS.border,
          titleColor: COLORS.primaryDark
        });

        // === PAGINA 2: CLAUSOLE GENERALI E SOTTOSCRIZIONE ===
        doc.addPage();
        y = drawContinuationHeader(doc, contTitle, data.contractNumber);

        y = drawSectionHeading(doc, y, "4", "Clausole Generali e Condizioni");

        y = drawClauseBlock(
          doc,
          y,
          "4.1 Natura transitoria e durata (L. 392/1978)",
          `La presente locazione ha natura strettamente transitoria e commerciale per il periodo indicato in epigrafe, non superiore a 30 giorni.${data.transienceReason ? ` Esigenza transitoria dichiarata dal Conduttore: "${data.transienceReason}".` : ""} Ai sensi degli artt. 27, 28, 35 e 41 della L. 392/1978 sono espressamente esclusi il rinnovo tacito nonché eventuali diritti di prelazione o riscatto.`,
          contTitle,
          data.contractNumber
        );

        y = drawClauseBlock(
          doc,
          y,
          "4.2 Registrazione fiscale (DPR 131/1986)",
          "Ai sensi del DPR 131/1986 (Tariffa, Parte II, art. 2-bis), le scritture private non autenticate di durata complessiva non superiore a 30 giorni nell'anno solare tra le medesime parti sono soggette a registrazione solo in caso d'uso. In caso di superamento di tale soglia cumulativa annua, la registrazione resta a carico delle parti nei termini di legge.",
          contTitle,
          data.contractNumber
        );

        y = drawClauseBlock(
          doc,
          y,
          "4.3 Adempimenti amministrativi (Comune di Trento)",
          "Tutti gli adempimenti abilitativi connessi allo svolgimento dell'attività temporanea presso il Comune di Trento — incluse l'eventuale presentazione della SCIA tramite sportello SUAP prima dell'apertura e la notifica sanitaria APSS ove prevista per il settore alimentare — restano ad esclusivo carico del Conduttore.",
          contTitle,
          data.contractNumber
        );

        y = drawClauseBlock(
          doc,
          y,
          "4.4 Attestazione energetica (APE)",
          "In ragione della durata complessiva non superiore a 30 giorni, la presente locazione è esonerata dagli obblighi di consegna, informativa e allegazione dell'Attestato di Prestazione Energetica ai sensi dell'art. 6 del D.Lgs. 192/2005.",
          contTitle,
          data.contractNumber
        );

        y = drawClauseBlock(
          doc,
          y,
          "4.5 Sublocazione, cauzione, polizza RC, utenze e riconsegna",
          [
            "È vietata la sublocazione o la cessione del contratto senza preventivo consenso scritto del Locatore.",
            `Deposito cauzionale: ${data.spaceSecurityDepositEur && data.spaceSecurityDepositEur > 0 ? `${formatEur(data.spaceSecurityDepositEur)} (regolato direttamente tra le parti alla consegna chiavi e restituito salvo danni eccedenti la normale usura)` : "non previsto (EUR 0,00)"}.`,
            `Utenze e spese accessorie: ${data.spaceUtilitiesIncluded === false ? "escluse dal canone e a carico del Conduttore secondo consumi o accordi scritti" : "incluse nel canone"}.`,
            `Polizza RC: ${data.spaceRcInsuranceRequired ? `obbligatoria a carico del Conduttore per l'intera durata${data.spaceRcInsuranceMinCoverageEur && data.spaceRcInsuranceMinCoverageEur > 0 ? ` (massimale minimo ${formatEur(data.spaceRcInsuranceMinCoverageEur)})` : ""}` : "non obbligatoria (raccomandata per attività aperte al pubblico)"}.`,
            ...(data.spaceCancellationPenaltyPolicy
              ? [`Penali di cancellazione: ${data.spaceCancellationPenaltyPolicy}.`]
              : []),
            "Il Conduttore custodisce l'immobile con ordinaria diligenza e restituisce chiavi e locali liberi da persone e cose al termine del periodo pattuito."
          ].join(" "),
          contTitle,
          data.contractNumber
        );

        y = drawClauseBlock(
          doc,
          y,
          "4.6 Sottoscrizione telematica",
          "Il presente contratto è concluso telematicamente tramite la piattaforma Trento Viva (art. 13 D.Lgs. 70/2003; art. 1350 n. 8 c.c.). L'accettazione da parte del Conduttore abilita la procedura di pagamento; la prenotazione diviene confermata esclusivamente al buon esito della transazione.",
          contTitle,
          data.contractNumber
        );

        y = ensureSpace(doc, y + 10, 175, contTitle, data.contractNumber);
        y = drawSectionHeading(doc, y, "5", "Sottoscrizione Elettronica e Integrità");

        y = drawCalloutBox(doc, y, {
          title: data.isSigned
            ? "Stato: ACCETTATO TELEMATICAMENTE DAL CONDUTTORE"
            : "Stato: IN ATTESA DI ACCETTAZIONE DEL CONDUTTORE",
          body: [
            data.isSigned
              ? `Data e ora accettazione: ${formatDateTimeUtc(data.signedAt)}${data.signerIp ? `  |  IP firmatario: ${data.signerIp}` : ""}`
              : "L'accettazione telematica abilita la fase di pagamento; il calendario viene bloccato definitivamente solo a pagamento confermato.",
            `Prenotazione ID: ${data.bookingId}  |  Hash integrità SHA-256: ${integrityHash}`
          ].join("\n"),
          bg: data.isSigned ? COLORS.successBg : COLORS.warningBg,
          accent: data.isSigned ? COLORS.success : COLORS.warning,
          borderColor: data.isSigned ? "#A5D4B8" : COLORS.warningBorder,
          titleColor: data.isSigned ? COLORS.success : COLORS.warning,
          fontSize: 7.4
        });
        y += 16;

        const sigGap = 14;
        const sigW = (CONTENT_WIDTH - sigGap) / 2;
        const sigH = 66;
        const sigSpecs = [
          {
            role: "IL LOCATORE (PROPRIETARIO)",
            name: data.landlordName,
            note: "Contratto predisposto su Trento Viva"
          },
          {
            role: "IL CONDUTTORE (CREATORE)",
            name: data.creatorName,
            note: data.isSigned
              ? `Accettato il ${formatDateIt(data.signedAt ?? data.startDate)}`
              : "In attesa di firma telematica"
          }
        ];

        sigSpecs.forEach((sig, idx) => {
          const sx = PAGE_MARGIN_X + idx * (sigW + sigGap);
          doc
            .save()
            .roundedRect(sx, y, sigW, sigH, 6)
            .fillAndStroke(COLORS.white, COLORS.border)
            .restore();
          doc
            .font("Helvetica-Bold")
            .fontSize(6.8)
            .fillColor(COLORS.primary)
            .text(sig.role, sx + 12, y + 10, { width: sigW - 24, lineBreak: false });
          doc
            .font("Helvetica-Bold")
            .fontSize(8.8)
            .fillColor(COLORS.text)
            .text(pdfText(sig.name), sx + 12, y + 23, { width: sigW - 24, lineBreak: false });
          doc
            .save()
            .strokeColor(COLORS.border)
            .lineWidth(0.7)
            .moveTo(sx + 12, y + 46)
            .lineTo(sx + sigW - 12, y + 46)
            .stroke()
            .restore();
          doc
            .font("Helvetica")
            .fontSize(7.1)
            .fillColor(COLORS.muted)
            .text(pdfText(sig.note), sx + 12, y + 50, { width: sigW - 24, lineBreak: false });
        });
      },
      contTitle,
      `Trento Viva • Contratto prototipale ${data.contractNumber} • Comune di Trento`
    );
  }

  renderReceiptHtml(data: ReceiptTemplateData): string {
    const bolloRequired = data.totalChargedToCreatorEur > BOLLO_THRESHOLD_EUR;
    return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Ricevuta ${escapeHtml(data.receiptId)} — Trento Viva</title>
  ${buildSharedHtmlStyles()}
</head>
<body>
  <article class="doc-sheet">
    <header class="doc-header">
      <div>
        <p class="doc-brand">Trento Viva — Temporary Store ${htmlEntity("amp")} Pop-Up</p>
        <h1>RICEVUTA DI PAGAMENTO SIMULATO</h1>
        <p style="margin:6px 0 0;font-size:12px;opacity:.9;">Conferma transazione digitale • ${escapeHtml(data.provider)}</p>
      </div>
      <div class="doc-meta-ref">
        <div style="font-size:11px;opacity:.85;">CODICE RICEVUTA</div>
        <div style="font-weight:700;font-size:14px;">${escapeHtml(data.receiptId)}</div>
        <span class="doc-badge doc-badge--ok">PAGATO</span>
      </div>
    </header>
    <div class="doc-body">
      <p style="margin-top:0;font-size:13px;color:var(--tv-muted);">
        <strong>Prenotazione:</strong> ${escapeHtml(data.bookingId)}
        ${data.contractNumber ? ` | <strong>Contratto:</strong> ${escapeHtml(data.contractNumber)}` : ""}
        | <strong>Data Pagamento:</strong> ${escapeHtml(formatDateTimeUtc(data.paidAt))}
      </p>

      <h2>1. Riferimenti Transazione</h2>
      <div class="grid-2">
        <div class="card">
          <p style="font-size:11px;font-weight:700;color:var(--tv-primary);text-transform:uppercase;">Creatore Pagante</p>
          <p><strong>${escapeHtml(data.creatorName)}</strong></p>
          ${data.creatorOrganization ? `<p>Organizzazione: ${escapeHtml(data.creatorOrganization)}</p>` : ""}
        </div>
        <div class="card">
          <p style="font-size:11px;font-weight:700;color:var(--tv-primary);text-transform:uppercase;">Proprietario Beneficiario</p>
          <p><strong>${escapeHtml(data.landlordName)}</strong></p>
          ${data.landlordOrganization ? `<p>Organizzazione: ${escapeHtml(data.landlordOrganization)}</p>` : ""}
        </div>
      </div>

      <h2>2. Locale e Periodo Confermato</h2>
      <div class="card">
        <p><strong>Locale Prenotato:</strong> ${escapeHtml(data.spaceTitle)} — ${escapeHtml(data.spaceAddress)}</p>
        <p><strong>Periodo Confermato:</strong> dal ${escapeHtml(formatDateIt(data.startDate))} al ${escapeHtml(formatDateIt(data.endDate))} (${data.durationDays} giorni)</p>
      </div>

      <h2>3. Dettaglio Importi Addebitati</h2>
      <table>
        <thead>
          <tr><th>Voce</th><th>Importo</th></tr>
        </thead>
        <tbody>
          <tr><td>Canone base di locazione</td><td>${escapeHtml(formatEur(data.baseRentEur))}</td></tr>
          <tr class="row-alt"><td>Commissione servizio Creatore (+${escapeHtml(CREATOR_FEE_PCT)})</td><td>${escapeHtml(formatEur(data.creatorFeeEur))}</td></tr>
          <tr class="row-total"><td>Totale Pagato</td><td>${escapeHtml(formatEur(data.totalChargedToCreatorEur))}</td></tr>
        </tbody>
      </table>

      <div class="callout">
        <strong>Note fiscali e validità:</strong>
        ${
          bolloRequired
            ? `per importi superiori a ${escapeHtml(formatEur(BOLLO_THRESHOLD_EUR))} su quietanze non soggette a IVA si applica l'imposta di bollo di € 2,00 (DPR 642/1972).`
            : `imposta di bollo non dovuta (importo pari o inferiore a ${escapeHtml(formatEur(BOLLO_THRESHOLD_EUR))} — DPR 642/1972).`
        }
        Documento di riepilogo generato in modalità simulata; non costituisce fattura elettronica ai sensi dell'art. 21 del DPR 633/1972.
      </div>
    </div>
    <footer class="doc-footer">
      Trento Viva — Ricevuta di pagamento ${escapeHtml(data.receiptId)} • Documento generato automaticamente.
    </footer>
  </article>
</body>
</html>`;
  }

  async renderReceiptPdf(data: ReceiptTemplateData): Promise<Buffer> {
    const bolloRequired = data.totalChargedToCreatorEur > BOLLO_THRESHOLD_EUR;
    const docTitle = `Ricevuta di Pagamento (${data.receiptId})`;

    return renderPdfBuffer(
      (doc) => {
        let y = drawHeroBanner(doc, {
          docTitle: "RICEVUTA DI PAGAMENTO",
          subtitle: `Conferma transazione digitale • Gateway ${data.provider}`,
          refLabel: "CODICE RICEVUTA",
          refCode: data.receiptId,
          badgeText: "PAGATO",
          badgeBg: COLORS.successBg,
          badgeColor: COLORS.success
        });

        y = drawMetaStrip(doc, y, [
          { label: "Prenotazione", value: data.bookingId.slice(-10).toUpperCase() },
          { label: "Contratto", value: data.contractNumber ?? "N/D" },
          { label: "Gateway", value: data.provider },
          { label: "Data pagamento", value: formatDateIt(data.paidAt) }
        ]);
        y += 22;

        y = drawSectionHeading(doc, y, "1", "Soggetti della Transazione");
        y = drawTwoColumnParties(
          doc,
          y,
          {
            roleLabel: "Pagante (Creatore)",
            name: data.creatorName,
            lines: [
              ...(data.creatorOrganization
                ? [{ label: "Organizzazione", value: data.creatorOrganization }]
                : []),
              { label: "Operazione", value: "Addebito prenotazione" }
            ]
          },
          {
            roleLabel: "Beneficiario (Proprietario)",
            name: data.landlordName,
            lines: [
              ...(data.landlordOrganization
                ? [{ label: "Organizzazione", value: data.landlordOrganization }]
                : []),
              { label: "Qualifica", value: "Locatore dello spazio" }
            ]
          }
        );
        y += 22;

        y = drawSectionHeading(doc, y, "2", "Spazio Prenotato e Periodo Confermato");
        y = drawDetailCard(doc, y, [
          { label: "Locale commerciale", value: data.spaceTitle },
          { label: "Indirizzo", value: data.spaceAddress },
          {
            label: "Periodo confermato",
            value: `Dal ${formatDateIt(data.startDate)} al ${formatDateIt(data.endDate)} (${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"})`
          },
          { label: "Timestamp UTC", value: formatDateTimeUtc(data.paidAt) }
        ]);
        y += 22;

        y = drawSectionHeading(doc, y, "3", "Riepilogo Economico Pagamento");
        y = drawMoneyTable(doc, y, "Descrizione voce", "Importo", [
          {
            label: "Canone base di locazione temporanea",
            sublabel: `${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"} di occupazione spazio`,
            amount: formatEur(data.baseRentEur)
          },
          {
            label: `Commissione servizio Creatore (+${CREATOR_FEE_PCT})`,
            sublabel: "Fee piattaforma di gestione prenotazione e tutela",
            amount: formatEur(data.creatorFeeEur)
          },
          {
            label: "Totale pagato dal Creatore",
            amount: formatEur(data.totalChargedToCreatorEur),
            tone: "total"
          }
        ]);
        y += 22;

        drawCalloutBox(doc, y, {
          title: "Note fiscali e validità",
          body: [
            bolloRequired
              ? `• Imposta di bollo: per importi superiori a ${formatEur(BOLLO_THRESHOLD_EUR)} su quietanze non soggette a IVA si applica l'imposta di bollo di € 2,00 (DPR 642/1972).`
              : `• Imposta di bollo: non dovuta (importo pari o inferiore a ${formatEur(BOLLO_THRESHOLD_EUR)} — DPR 642/1972).`,
            "• Valore del documento: quietanza di pagamento prodotta da Trento Viva in modalità prototipale. Non sostituisce la fattura elettronica ai sensi dell'art. 21 del DPR 633/1972."
          ].join("\n"),
          bg: COLORS.surfaceTint,
          accent: COLORS.primary,
          borderColor: COLORS.border,
          titleColor: COLORS.primaryDark,
          fontSize: 7.7
        });
      },
      docTitle,
      `Trento Viva • Ricevuta di pagamento ${data.receiptId} • Documento riepilogativo`
    );
  }

  async renderTaxReceipt730Pdf(data: TaxReceipt730TemplateData): Promise<Buffer> {
    const bolloRequired = data.grossRentEur > BOLLO_THRESHOLD_EUR;
    const docTitle = `Prospetto Fiscale (${data.receiptNumber})`;

    return renderPdfBuffer(
      (doc) => {
        let y = drawHeroBanner(doc, {
          docTitle: "PROSPETTO FISCALE RIEPILOGATIVO",
          subtitle: "Locazioni commerciali temporanee • Riepilogo corrispettivi",
          refLabel: "N. PROSPETTO",
          refCode: data.receiptNumber,
          badgeText: `ANNO ${data.fiscalYear}`,
          badgeBg: COLORS.primarySoft,
          badgeColor: COLORS.primaryDark
        });

        y = drawMetaStrip(doc, y, [
          { label: "Anno imposta", value: String(data.fiscalYear) },
          { label: "Prenotazione", value: data.bookingId.slice(-10).toUpperCase() },
          { label: "Contratto", value: data.contractNumber ?? "N/D" },
          { label: "Data incasso", value: formatDateIt(data.paidAt) }
        ]);
        y += 22;

        y = drawSectionHeading(doc, y, "1", "Dati Fiscali delle Parti");
        y = drawTwoColumnParties(
          doc,
          y,
          {
            roleLabel: "Locatore (Proprietario)",
            name: data.landlordName,
            lines: [
              { label: "CF / P.IVA", value: formatFiscalCode(data.landlordFiscalCode) },
              { label: "Qualifica", value: "Beneficiario del canone" }
            ]
          },
          {
            roleLabel: "Conduttore (Creatore)",
            name: data.creatorName,
            lines: [
              { label: "CF / P.IVA", value: formatFiscalCode(data.creatorFiscalCode) },
              { label: "Qualifica", value: "Conduttore temporaneo" }
            ]
          }
        );
        y += 22;

        y = drawSectionHeading(doc, y, "2", "Immobile Locato e Periodo");
        y = drawDetailCard(doc, y, [
          { label: "Immobile commerciale", value: data.spaceTitle },
          { label: "Ubicazione", value: `${data.spaceAddress} (${data.spaceDistrict}, Trento)` },
          {
            label: "Periodo locazione",
            value: `Dal ${formatDateIt(data.startDate)} al ${formatDateIt(data.endDate)} (${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"})`
          }
        ]);
        y += 22;

        y = drawSectionHeading(doc, y, "3", "Riepilogo Economico dei Corrispettivi");
        y = drawMoneyTable(doc, y, "Voce riepilogativa", "Importo", [
          {
            label: "Canone lordo di locazione commerciale",
            sublabel: "Corrispettivo complessivo pattuito per il periodo",
            amount: formatEur(data.grossRentEur)
          },
          {
            label: `Commissione intermediazione piattaforma (-${LANDLORD_FEE_PCT})`,
            sublabel: "Costo del servizio di intermediazione Trento Viva",
            amount: `-${formatEur(data.platformCommissionEur)}`
          },
          {
            label: "Netto liquidato al Proprietario",
            amount: formatEur(data.netLandlordIncomeEur),
            tone: "success"
          }
        ]);
        y += 22;

        drawCalloutBox(doc, y, {
          title: "Annotazioni",
          body: [
            "• Natura del documento: attestazione riepilogativa dei corrispettivi di locazione commerciale temporanea prodotta da Trento Viva (RF-12) a supporto contabile e dichiarativo. Il trattamento fiscale dipende dal regime proprio del Locatore (IRPEF ordinaria per persone fisiche non titolari di P.IVA; fatturazione elettronica per soggetti IVA). Non sostituisce fattura elettronica ai sensi dell'art. 21 del DPR 633/1972.",
            bolloRequired
              ? `• Imposta di bollo: per quietanze non soggette a IVA di importo superiore a ${formatEur(BOLLO_THRESHOLD_EUR)} è dovuta l'imposta di bollo di € 2,00 (DPR 642/1972).`
              : `• Imposta di bollo: non dovuta per importi pari o inferiori a ${formatEur(BOLLO_THRESHOLD_EUR)} (DPR 642/1972).`,
            "• Conservazione dati: i riferimenti delle parti e dei corrispettivi sono trattati in conformità agli obblighi informativi vigenti (Direttiva DAC7)."
          ].join("\n"),
          bg: COLORS.surfaceTint,
          accent: COLORS.primary,
          borderColor: COLORS.border,
          titleColor: COLORS.primaryDark,
          fontSize: 7.5
        });
      },
      docTitle,
      `Trento Viva • Prospetto fiscale riepilogativo ${data.receiptNumber} • Anno ${data.fiscalYear}`
    );
  }

  async renderHandoverReportPdf(data: HandoverReportTemplateData): Promise<Buffer> {
    const docTitle = `Verbale Consegna/Riconsegna (${data.reportNumber})`;

    return renderPdfBuffer(
      (doc) => {
        let y = drawHeroBanner(doc, {
          docTitle: "VERBALE DI CONSEGNA E RICONSEGNA",
          subtitle: "Modello operativo check-in / check-out • Locazione commerciale temporanea",
          refLabel: "N. VERBALE",
          refCode: data.reportNumber,
          badgeText: "DA COMPILARE",
          badgeBg: COLORS.primarySoft,
          badgeColor: COLORS.primaryDark
        });

        y = drawMetaStrip(doc, y, [
          { label: "Prenotazione", value: data.bookingId.slice(-10).toUpperCase() },
          { label: "Contratto", value: data.contractNumber ?? "N/D" },
          { label: "Check-in", value: formatDateIt(data.startDate) },
          { label: "Check-out", value: formatDateIt(data.endDate) }
        ]);
        y += 20;

        y = drawSectionHeading(doc, y, "1", "Parti e Dati dell'Immobile");
        y = drawTwoColumnParties(
          doc,
          y,
          {
            roleLabel: "Locatore (Proprietario)",
            name: data.landlordName,
            lines: [
              { label: "Ragione sociale", value: data.landlordOrganization ?? "Persona fisica" },
              { label: "Ruolo", value: "Parte consegnante" }
            ]
          },
          {
            roleLabel: "Conduttore (Creatore)",
            name: data.creatorName,
            lines: [
              { label: "Ragione sociale", value: data.creatorOrganization ?? "Persona fisica" },
              { label: "Ruolo", value: "Parte ricevente" }
            ]
          }
        );
        y += 18;

        y = drawDetailCard(doc, y, [
          { label: "Locale commerciale", value: data.spaceTitle },
          { label: "Indirizzo", value: `${data.spaceAddress} (${data.spaceDistrict}, Trento)` },
          { label: "Dati catastali", value: data.cadastralData ?? "Da verificare in loco" },
          { label: "Destinazione d'uso", value: data.intendedUse ?? "Commerciale temporaneo" },
          {
            label: "Periodo",
            value: `Dal ${formatDateIt(data.startDate)} al ${formatDateIt(data.endDate)} (${data.durationDays} ${data.durationDays === 1 ? "giorno" : "giorni"})`
          },
          {
            label: "Orari indicati",
            value: `Allestimento: ${data.setupHours ?? "N/D"} • Apertura: ${data.openingHours ?? "N/D"} • Riconsegna: ${data.handoverHours ?? "N/D"}`
          },
          {
            label: "Deposito cauzionale",
            value: data.securityDepositEur > 0 ? formatEur(data.securityDepositEur) : "Non previsto (€ 0,00)"
          },
          {
            label: "Utenze",
            value: data.utilitiesIncluded ? "Incluse nel canone" : "Escluse (da rilevare con contatori)"
          }
        ]);
        y += 20;

        y = drawSectionHeading(doc, y, "2", "Checklist Check-in (Consegna chiavi e stato locale)");
        y = drawDetailCard(doc, y, [
          { label: "Chiavi / badge consegnati", value: "N. copie: ________   Tipologia: ____________________________" },
          { label: "Stato pareti / pavimenti / vetrine", value: "[ ] Conforme   [ ] Note/difetti preesistenti: ________________" },
          { label: "Impianto elettrico / illuminazione", value: "[ ] Funzionante   [ ] Anomalie: _____________________________" },
          { label: "Servizi igienici e pulizie iniziali", value: "[ ] Idonei   [ ] Note: _____________________________________" },
          { label: "Letture contatori (se applicabile)", value: "Luce (kWh): ___________  Gas (m3): ___________  Acqua: ______" },
          { label: "Data e ora consegna", value: "____/____/202__   ore ____:____" }
        ]);
        y += 20;

        y = drawSectionHeading(doc, y, "3", "Checklist Check-out (Riconsegna e deposito cauzionale)");
        y = drawDetailCard(doc, y, [
          { label: "Chiavi / badge restituiti", value: "[ ] Tutti restituiti   [ ] Mancanti: _________________________" },
          { label: "Stato locale e pulizia finale", value: "[ ] Come da consegna   [ ] Danni/criticità: _________________" },
          { label: "Letture contatori finali", value: "Luce (kWh): ___________  Gas (m3): ___________  Acqua: ______" },
          { label: "Esito deposito cauzionale", value: "[ ] Integrale   [ ] Trattenuta € __________  [ ] N/A" },
          { label: "Data e ora riconsegna", value: "____/____/202__   ore ____:____" }
        ]);
        y += 24;

        y = drawSectionHeading(doc, y, "4", "Sottoscrizioni delle Parti");
        drawTwoColumnParties(
          doc,
          y,
          {
            roleLabel: "Firma Locatore",
            name: data.landlordName,
            lines: [
              { label: "Check-in", value: "___________________________" },
              { label: "Check-out", value: "___________________________" }
            ]
          },
          {
            roleLabel: "Firma Conduttore",
            name: data.creatorName,
            lines: [
              { label: "Check-in", value: "___________________________" },
              { label: "Check-out", value: "___________________________" }
            ]
          }
        );
      },
      docTitle,
      `Trento Viva • Verbale di consegna/riconsegna ${data.reportNumber} • Modello operativo`
    );
  }
}
