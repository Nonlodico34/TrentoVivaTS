import {
  CREATOR_SERVICE_FEE_RATE,
  LANDLORD_PLATFORM_FEE_RATE
} from "../src/constants/fees";
import {
  computeContractIntegrityHash,
  ContractTemplateData,
  DocumentRendererService,
  ReceiptTemplateData,
  TaxReceipt730TemplateData
} from "../src/services/documentRenderer.service";

function countPdfPages(pdfBuffer: Buffer): number {
  const raw = pdfBuffer.toString("latin1");
  const matches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

describe("DocumentRendererService (PDFKit layout, testi legali/fiscali e HTML)", () => {
  const renderer = new DocumentRendererService();

  const sampleContract: ContractTemplateData = {
    contractNumber: "TV-CTR-2026-AB12CD",
    bookingId: "661000000000000000ab12cd",
    spaceTitle: "Galleria Artigianale «Belenzani» & Café — Società Trento",
    spaceAddress: "Via Rodolfo Belenzani 18, 38122 Trento TN",
    spaceDistrict: "Centro Storico",
    creatorName: "Niccolò D'Angelo",
    creatorOrganization: "Atelier Città L'Adige S.r.l.",
    creatorFiscalCode: "02655440229",
    landlordName: "Beatrice Ferrarò",
    landlordOrganization: "Immobiliare Dolomiti S.a.s.",
    landlordFiscalCode: "FRRBRC79M45L378K",
    startDate: "2026-12-10",
    endDate: "2026-12-18",
    durationDays: 9,
    baseRentEur: 900,
    creatorFeeEur: 90,
    landlordFeeEur: 45,
    totalChargedToCreatorEur: 990,
    netPayoutToLandlordEur: 855,
    isSigned: true,
    signedAt: "2026-12-01T14:22:33.000Z",
    signerIp: "203.0.113.42"
  };

  const sampleReceipt: ReceiptTemplateData = {
    receiptId: "RCP-2026-998877",
    bookingId: "661000000000000000ab12cd",
    contractNumber: "TV-CTR-2026-AB12CD",
    spaceTitle: "Galleria Artigianale «Belenzani»",
    spaceAddress: "Via Rodolfo Belenzani 18, 38122 Trento TN",
    creatorName: "Niccolò D'Angelo",
    creatorOrganization: "Atelier Città L'Adige S.r.l.",
    landlordName: "Beatrice Ferrarò",
    landlordOrganization: "Immobiliare Dolomiti S.a.s.",
    startDate: "2026-12-10",
    endDate: "2026-12-18",
    durationDays: 9,
    baseRentEur: 900,
    creatorFeeEur: 90,
    landlordFeeEur: 45,
    totalChargedToCreatorEur: 990,
    netPayoutToLandlordEur: 855,
    provider: "STRIPE",
    paidAt: "2026-12-01T14:30:00.000Z"
  };

  const sampleTaxReceipt: TaxReceipt730TemplateData = {
    receiptNumber: "TV-730-2026-AB12CD",
    fiscalYear: 2026,
    bookingId: "661000000000000000ab12cd",
    contractNumber: "TV-CTR-2026-AB12CD",
    landlordName: "Beatrice Ferrarò",
    landlordFiscalCode: "FRRBRC79M45L378K",
    creatorName: "Atelier Città L'Adige S.r.l.",
    creatorFiscalCode: "02655440229",
    spaceTitle: "Galleria Artigianale «Belenzani»",
    spaceAddress: "Via Rodolfo Belenzani 18, 38122 Trento TN",
    spaceDistrict: "Centro Storico",
    startDate: "2026-12-10",
    endDate: "2026-12-18",
    durationDays: 9,
    grossRentEur: 900,
    platformCommissionEur: 45,
    netLandlordIncomeEur: 855,
    paidAt: "2026-12-01"
  };

  it("genera un contratto PDF 1.4 multipagina con logo incorporato", async () => {
    const pdf = await renderer.renderContractPdf(sampleContract);
    const raw = pdf.toString("latin1");

    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).toContain("%%EOF");
    expect(raw).toContain("/Subtype /Image");
    expect(countPdfPages(pdf)).toBeGreaterThanOrEqual(2);
    expect(pdf.length).toBeGreaterThan(20_000);
  });

  it("genera una ricevuta PDF 1.4 su pagina singola con logo incorporato", async () => {
    const pdf = await renderer.renderReceiptPdf(sampleReceipt);
    const raw = pdf.toString("latin1");

    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).toContain("%%EOF");
    expect(raw).toContain("/Subtype /Image");
    expect(countPdfPages(pdf)).toBe(1);
  });

  it("genera il prospetto fiscale PDF 1.4 su pagina singola con logo incorporato", async () => {
    const pdf = await renderer.renderTaxReceipt730Pdf(sampleTaxReceipt);
    const raw = pdf.toString("latin1");

    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).toContain("%%EOF");
    expect(raw).toContain("/Subtype /Image");
    expect(countPdfPages(pdf)).toBe(1);
  });

  it("esegue correttamente escape dell'apice, stampa clausole formali senza note da audit e include hash SHA-256", () => {
    const html = renderer.renderContractHtml(sampleContract);
    const expectedHash = computeContractIntegrityHash(sampleContract);
    const creatorPct = `${CREATOR_SERVICE_FEE_RATE * 100}%`;
    const landlordPct = `${LANDLORD_PLATFORM_FEE_RATE * 100}%`;

    expect(html).toContain("CONTRATTO DI AFFITTO TEMPORANEO SIMULATO");
    expect(html).toContain(`Niccolò D${String.fromCharCode(38)}#39;Angelo`);
    expect(html).toContain(`Atelier Città L${String.fromCharCode(38)}#39;Adige S.r.l.`);
    expect(html).toContain("Immobiliare Dolomiti S.a.s.");
    expect(html).toContain(`+${creatorPct}`);
    expect(html).toContain(`-${landlordPct}`);
    expect(html).toContain("L. 392/1978");
    expect(html).toContain("DPR 131/1986");
    expect(html).toContain("SCIA SUAP");
    expect(html).toContain("D.Lgs. 192/2005");
    expect(html).toContain("@media print");
    expect(html).toContain(expectedHash);

    expect(html).not.toContain("20945/2026");
    expect(html).not.toContain("locazioni brevi");
    expect(html).not.toContain("AdE Risp.");
    expect(html).not.toContain("€ 27,00");
  });

  it("applica correttamente la nota sintetica sul bollo nella ricevuta HTML in base a € 77,47", () => {
    const aboveHtml = renderer.renderReceiptHtml(sampleReceipt);
    expect(aboveHtml).toContain("si applica l'imposta di bollo di € 2,00");
    expect(aboveHtml).toContain(`Atelier Città L${String.fromCharCode(38)}#39;Adige S.r.l.`);
    expect(aboveHtml).toContain("Immobiliare Dolomiti S.a.s.");

    const belowHtml = renderer.renderReceiptHtml({
      ...sampleReceipt,
      baseRentEur: 60,
      creatorFeeEur: 6,
      totalChargedToCreatorEur: 66
    });
    expect(belowHtml).toContain("imposta di bollo non dovuta");
  });
});