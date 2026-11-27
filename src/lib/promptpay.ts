import generatePayload from "promptpay-qr";

/** EMVCo PromptPay payload with the amount fixed (amount in satang). 0 = no amount (customer types it). */
export function promptPayPayload(promptpayId: string, amountSatang: number): string {
  const id = promptpayId.replace(/[^0-9]/g, "");
  if (!amountSatang) return generatePayload(id, {});
  return generatePayload(id, { amount: Number((amountSatang / 100).toFixed(2)) });
}
