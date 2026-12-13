import crypto from "node:crypto";
import { PaymentStatus } from "../constants/statuses";

export type SimulatedGatewayOutcome = "PAID" | "FAILED" | "TIMEOUT";

export interface GatewayAuthorizationRequest {
  bookingId: string;
  amountEur: number;
  simulatedOutcome?: SimulatedGatewayOutcome;
}

export interface GatewayAuthorizationResult {
  status: PaymentStatus.PAID | PaymentStatus.FAILED | PaymentStatus.TIMEOUT;
  provider: string;
  receiptId?: string;
  failureReason?: string;
  processedAt: Date;
}

/**
 * Simulatore deterministico di pagamento digitale senza dati carta reali (RF-09, RNF-07).
 */
export class PaymentGatewaySimulator {
  private readonly providerName = "SIMULATED_PCI_GATEWAY";

  async authorize(request: GatewayAuthorizationRequest): Promise<GatewayAuthorizationResult> {
    const outcome: SimulatedGatewayOutcome = request.simulatedOutcome ?? "PAID";
    const now = new Date();

    if (outcome === "FAILED") {
      return {
        status: PaymentStatus.FAILED,
        provider: this.providerName,
        failureReason: "Autorizzazione simulata rifiutata dal circuito di pagamento",
        processedAt: now
      };
    }

    if (outcome === "TIMEOUT") {
      return {
        status: PaymentStatus.TIMEOUT,
        provider: this.providerName,
        failureReason: "Timeout simulato nella risposta del gateway di pagamento",
        processedAt: now
      };
    }

    const token = crypto.randomBytes(4).toString("hex").toUpperCase();
    const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
    const receiptId = `RCPT-${dateStamp}-${request.bookingId.slice(-6).toUpperCase()}-${token}`;

    return {
      status: PaymentStatus.PAID,
      provider: this.providerName,
      receiptId,
      processedAt: now
    };
  }
}
