import { CreatePaymentIntentRequest } from './payment.interface';
import { RazorpayGatewayAdapter } from './razorpay.adapter';

const activeGateway = new RazorpayGatewayAdapter();

export const paymentService = {
  getGatewayStatus() {
    return activeGateway.getStatus();
  },

  isConfigured(): boolean {
    return activeGateway.isConfigured();
  },

  createPaymentIntent(input: CreatePaymentIntentRequest) {
    return activeGateway.createPaymentIntent(input);
  },

  verifyWebhookSignature(payload: string, signature: string): boolean {
    return activeGateway.verifyWebhookSignature(payload, signature);
  },
};
