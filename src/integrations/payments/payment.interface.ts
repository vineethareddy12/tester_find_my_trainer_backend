export interface CreatePaymentIntentRequest {
  amountMinorUnits: number;
  currency: string;
  receiptReference: string;
  customerEmail?: string;
  metadata?: Record<string, string>;
}

export interface CreatePaymentIntentResult {
  provider: string;
  intentId: string;
  amountMinorUnits: number;
  currency: string;
  status: 'CREATED' | 'NOT_CONFIGURED';
  checkoutUrl?: string;
}

export interface PaymentGatewayStatus {
  provider: string;
  configured: boolean;
  mode: 'live_gateway' | 'manual_invoicing';
  message: string;
}

export interface PaymentGatewayAdapter {
  getProviderName(): string;
  isConfigured(): boolean;
  getStatus(): PaymentGatewayStatus;
  createPaymentIntent(input: CreatePaymentIntentRequest): Promise<CreatePaymentIntentResult>;
  verifyWebhookSignature(payload: string, signature: string): boolean;
}
