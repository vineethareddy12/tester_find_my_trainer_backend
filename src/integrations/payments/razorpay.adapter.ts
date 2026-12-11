import { createHmac } from 'node:crypto';
import {
  CreatePaymentIntentRequest,
  CreatePaymentIntentResult,
  PaymentGatewayAdapter,
  PaymentGatewayStatus,
} from './payment.interface';

export class RazorpayGatewayAdapter implements PaymentGatewayAdapter {
  private readonly keyId = process.env.RAZORPAY_KEY_ID || '';
  private readonly keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  private readonly webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

  getProviderName(): string {
    return 'razorpay';
  }

  isConfigured(): boolean {
    return Boolean(this.keyId && this.keySecret);
  }

  getStatus(): PaymentGatewayStatus {
    const configured = this.isConfigured();
    return {
      provider: configured ? 'razorpay' : 'none',
      configured,
      mode: configured ? 'live_gateway' : 'manual_invoicing',
      message: configured
        ? 'Razorpay gateway keys detected and ready.'
        : 'Online payment gateway keys are not configured; corporate & booking invoices operate in Admin manual invoicing mode.',
    };
  }

  async createPaymentIntent(input: CreatePaymentIntentRequest): Promise<CreatePaymentIntentResult> {
    if (!this.isConfigured()) {
      throw new Error(
        'Payment gateway is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET before creating live payment intents.',
      );
    }

    const authHeader = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountMinorUnits,
        currency: input.currency.toUpperCase(),
        receipt: input.receiptReference,
        notes: input.metadata ?? {},
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Payment gateway order creation failed: ${errorText}`);
    }

    const data = (await response.json()) as { id: string; amount: number; currency: string };
    return {
      provider: 'razorpay',
      intentId: data.id,
      amountMinorUnits: data.amount,
      currency: data.currency,
      status: 'CREATED',
    };
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    if (!this.webhookSecret || !signature) return false;
    const expected = createHmac('sha256', this.webhookSecret).update(payload).digest('hex');
    return expected === signature;
  }
}
