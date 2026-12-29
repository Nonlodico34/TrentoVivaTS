const ITALIAN_CF_REGEX =
  /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
const ITALIAN_VAT_DIGITS_REGEX = /^\d{11}$/;
const EU_VAT_REGEX = /^[A-Z]{2}[A-Z0-9]{2,12}$/;
const ISO_COUNTRY_REGEX = /^[A-Z]{2}$/;
const IBAN_BASE_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

const CF_ODD_VALUES: Readonly<Record<string, number>> = {
  "0": 1, "1": 0, "2": 5, "3": 7, "4": 9, "5": 13, "6": 15, "7": 17, "8": 19, "9": 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
  N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23
};

const IBAN_LENGTH_BY_COUNTRY: Readonly<Record<string, number>> = {
  IT: 27,
  AT: 20,
  CH: 21,
  DE: 22,
  ES: 24,
  FR: 27,
  NL: 18,
  SI: 19
};

export function normalizeFiscalIdentifier(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

export function isValidIsoCountryCode(raw: string): boolean {
  return ISO_COUNTRY_REGEX.test(normalizeFiscalIdentifier(raw));
}

export function isValidItalianVatNumber(raw: string): boolean {
  const normalized = normalizeFiscalIdentifier(raw);
  const digits = normalized.startsWith("IT") ? normalized.slice(2) : normalized;
  if (!ITALIAN_VAT_DIGITS_REGEX.test(digits) || digits === "00000000000") {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const val = Number(digits[i]);
    if (i % 2 === 0) {
      sum += val;
    } else {
      const doubled = val * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    }
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(digits[10]);
}

export function isValidVatNumber(raw: string): boolean {
  const normalized = normalizeFiscalIdentifier(raw);
  if (normalized.startsWith("IT") || /^\d+$/.test(normalized)) {
    return isValidItalianVatNumber(normalized);
  }
  return EU_VAT_REGEX.test(normalized);
}

export function normalizeVatNumber(raw: string): string {
  const normalized = normalizeFiscalIdentifier(raw);
  if (ITALIAN_VAT_DIGITS_REGEX.test(normalized)) {
    return `IT${normalized}`;
  }
  return normalized;
}

export function isValidItalianFiscalCode(raw: string): boolean {
  const normalized = normalizeFiscalIdentifier(raw);
  if (!ITALIAN_CF_REGEX.test(normalized)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 15; i += 1) {
    const ch = normalized[i];
    if (i % 2 === 0) {
      const odd = CF_ODD_VALUES[ch];
      if (odd === undefined) {
        return false;
      }
      sum += odd;
    } else {
      const code = ch.charCodeAt(0);
      if (code >= 48 && code <= 57) {
        sum += code - 48;
      } else if (code >= 65 && code <= 90) {
        sum += code - 65;
      } else {
        return false;
      }
    }
  }

  const expectedCheck = String.fromCharCode(65 + (sum % 26));
  return normalized[15] === expectedCheck;
}

export function isValidIban(raw: string): boolean {
  const normalized = normalizeFiscalIdentifier(raw);
  if (!IBAN_BASE_REGEX.test(normalized)) {
    return false;
  }
  const expectedLength = IBAN_LENGTH_BY_COUNTRY[normalized.slice(0, 2)];
  if (expectedLength !== undefined && normalized.length !== expectedLength) {
    return false;
  }

  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const expanded = code - 55; // A=10 .. Z=35
      remainder = (remainder * 10 + Math.floor(expanded / 10)) % 97;
      remainder = (remainder * 10 + (expanded % 10)) % 97;
    } else {
      return false;
    }
  }
  return remainder === 1;
}

export interface Dac7ComplianceStatus {
  isComplete: boolean;
  missingFields: Array<"vatOrTaxCode" | "fiscalAddress" | "iban">;
  warnings: string[];
}

export function evaluateDac7Compliance(user: {
  vatOrTaxCode?: string;
  vatNumber?: string;
  fiscalAddress?: string;
  fiscalCountry?: string;
  iban?: string;
}): Dac7ComplianceStatus {
  const missingFields: Array<"vatOrTaxCode" | "fiscalAddress" | "iban"> = [];
  const warnings: string[] = [];

  const taxId = user.vatOrTaxCode?.trim();
  const vatNum = user.vatNumber?.trim();
  const address = user.fiscalAddress?.trim();
  const country = (user.fiscalCountry?.trim() || "IT").toUpperCase();
  const iban = user.iban?.trim();

  if (!taxId && !vatNum) {
    missingFields.push("vatOrTaxCode");
  } else if (taxId && country === "IT") {
    const normalizedTax = normalizeFiscalIdentifier(taxId);
    const validCf = isValidItalianFiscalCode(normalizedTax);
    const validVat = isValidItalianVatNumber(normalizedTax);
    if (!validCf && !validVat) {
      warnings.push(
        "Il campo Codice Fiscale / TIN non supera la verifica formale italiana (CF 16 caratteri o P.IVA 11 cifre)."
      );
    }
  }

  if (!address) {
    missingFields.push("fiscalAddress");
  }

  if (!iban) {
    missingFields.push("iban");
  } else if (!isValidIban(iban)) {
    warnings.push("L'IBAN memorizzato non supera la verifica ISO 13616 MOD 97-10.");
  }

  return {
    isComplete: missingFields.length === 0,
    missingFields,
    warnings
  };
}