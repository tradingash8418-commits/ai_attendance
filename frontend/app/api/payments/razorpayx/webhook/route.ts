import { NextRequest, NextResponse } from 'next/server';
import { RazorpayXServer } from '@/services/razorpayx.server';

/**
 * POST /api/payments/razorpayx/webhook
 * RazorpayX Webhook Event Listener.
 * Receives async payout notifications (payout.processed, payout.reversed, payout.failed)
 * with HMAC-SHA256 signature verification.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBuffer = Buffer.from(await request.arrayBuffer());
    const signature = request.headers.get('x-razorpay-signature') || '';
    const rawBody = rawBuffer.toString('utf-8');

    // Verify webhook signature
    const isValid = RazorpayXServer.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      console.warn('[RazorpayX Webhook] Invalid webhook signature detected.');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;
    const payoutEntity = payload.payload?.payout?.entity;

    console.log(`[RazorpayX Webhook] Received Event: ${event}, Payout ID: ${payoutEntity?.id}, Status: ${payoutEntity?.status}, UTR: ${payoutEntity?.utr}`);

    // Handle payout status updates (e.g., reversal, failure, or asynchronous processing completion)
    if (event === 'payout.processed') {
      console.log(`[RazorpayX Webhook] Payout ${payoutEntity?.id} confirmed processed by bank. UTR: ${payoutEntity?.utr}`);
    } else if (event === 'payout.reversed') {
      console.warn(`[RazorpayX Webhook] Payout ${payoutEntity?.id} was reversed by the destination bank. Reason: ${payoutEntity?.failure_reason}`);
    } else if (event === 'payout.failed') {
      console.error(`[RazorpayX Webhook] Payout ${payoutEntity?.id} failed. Reason: ${payoutEntity?.failure_reason}`);
    }

    return NextResponse.json({ status: 'ok', received: true, event }, { status: 200 });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Webhook processing failed';
    console.error('[RazorpayX Webhook] Error processing event:', error);
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
