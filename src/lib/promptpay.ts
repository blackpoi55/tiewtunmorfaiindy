import generatePayload from "promptpay-qr";

/** EMVCo PromptPay payload with the amount fixed (amount in satang). */
export function promptPayPayload(promptpayId: string, amountSatang: number): string {
  return generatePayload(promptpayId.replace(/[^0-9]/g, ""), { amount: Number((amountSatang / 100).toFixed(2)) });
}
