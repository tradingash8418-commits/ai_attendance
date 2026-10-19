import { NextRequest, NextResponse } from 'next/server';
import { RazorpayXServer } from '@/services/razorpayx.server';
import type { RazorpayXPayoutRequest, PayoutBatchItem } from '@/types/razorpayx';

/**
 * POST /api/payments/razorpayx/payout
 * Dispatches an individual payout to a worker or recipient with idempotency and ledger sync.
 */
export async function POST(request: NextRequest) {
  try {
    const body: RazorpayXPayoutRequest = await request.json();
    const {
      recipientName,
      recipientPhone,
      workerId,
      workerCode,
      accountType,
      vpaAddress,
      bankAccountNumber,
      bankIfsc,
      bankAccountName,
      amount,
      category = 'wage',
      notes = '',
      idempotencyKey,
      organizationId,
      adminEmail = 'Owner Admin',
    } = body;

    if (!recipientName || !recipientName.trim()) {
      return NextResponse.json({ error: 'Recipient name is required' }, { status: 400 });
    }
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: 'Valid payment amount > 0 is required' }, { status: 400 });
    }
    if (!idempotencyKey) {
      return NextResponse.json({ error: 'idempotencyKey is required' }, { status: 400 });
    }

    if (accountType === 'vpa') {
      const vpa = (vpaAddress || '').trim();
      if (!vpa || !vpa.includes('@')) {
        return NextResponse.json(
          { error: 'Invalid UPI handle. Format must be name@bank or number@upi' },
          { status: 400 }
        );
      }
    } else {
      const acc = (bankAccountNumber || '').trim();
      const ifsc = (bankIfsc || '').trim();
      if (!acc || acc.length < 8) {
        return NextResponse.json({ error: 'Invalid Bank Account Number' }, { status: 400 });
      }
      if (!ifsc || ifsc.length !== 11) {
        return NextResponse.json({ error: 'Invalid IFSC Code (must be 11 characters)' }, { status: 400 });
      }
    }

    const item: PayoutBatchItem = {
      id: `single_${Date.now()}`,
      recipientId: workerId,
      recipientType: workerId ? 'registered_worker' : 'adhoc_worker',
      recipientName: recipientName.trim(),
      recipientPhone,
      workerCode,
      accountType,
      vpaAddress,
      bankAccountNumber,
      bankIfsc,
      bankAccountName,
      amount,
      category,
      notes,
      status: 'pending',
      idempotencyKey,
    };

    const batchId = `single_payout_${Date.now()}`;

    const batchResult = await RazorpayXServer.executeBatchPayout({
      batchId,
      idempotencyKey,
      adminEmail,
      organizationId,
      items: [item],
      title: `Direct Payout to ${recipientName}`,
    });

    const processedItem = batchResult.items[0];

    return NextResponse.json(
      {
        success: batchResult.status === 'completed',
        item: processedItem,
        isSimulation: batchResult.isSimulation,
        message: batchResult.message,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to dispatch payout';
    console.error('[API /api/payments/razorpayx/payout] Error:', error);
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}
