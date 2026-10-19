import { NextRequest, NextResponse } from 'next/server';
import { RazorpayXServer } from '@/services/razorpayx.server';
import type { RazorpayXBatchExecuteRequest } from '@/types/razorpayx';

/**
 * POST /api/payments/razorpayx/batch/execute
 * Atomically executes a batch of payouts with race-condition locking,
 * strict banking idempotency, and automatic synchronization to Khata ledger.
 */
export async function POST(request: NextRequest) {
  try {
    const body: RazorpayXBatchExecuteRequest = await request.json();
    const { batchId, idempotencyKey, adminEmail, organizationId, items, title } = body;

    if (!batchId || !idempotencyKey) {
      return NextResponse.json(
        { error: 'Missing required parameters: batchId and idempotencyKey are mandatory.' },
        { status: 400 }
      );
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'Cannot execute empty batch. At least 1 recipient is required.' },
        { status: 400 }
      );
    }

    // Server-side validation of items (security sanitize)
    for (const item of items) {
      if (!item.recipientName || !item.recipientName.trim()) {
        return NextResponse.json(
          { error: `Invalid recipient: Name is required for item ${item.id || 'unknown'}` },
          { status: 400 }
        );
      }
      if (typeof item.amount !== 'number' || isNaN(item.amount) || item.amount <= 0) {
        return NextResponse.json(
          { error: `Invalid amount for recipient ${item.recipientName}: Must be a positive number.` },
          { status: 400 }
        );
      }
      if (item.accountType === 'vpa') {
        const vpa = (item.vpaAddress || '').trim();
        if (!vpa || !vpa.includes('@')) {
          return NextResponse.json(
            { error: `Invalid UPI handle for ${item.recipientName}: "${vpa}". Format must be name@bank or number@upi.` },
            { status: 400 }
          );
        }
      } else if (item.accountType === 'bank_account') {
        const acc = (item.bankAccountNumber || '').trim();
        const ifsc = (item.bankIfsc || '').trim();
        if (!acc || acc.length < 8) {
          return NextResponse.json(
            { error: `Invalid Bank Account Number for ${item.recipientName}. Must be at least 8 digits.` },
            { status: 400 }
          );
        }
        if (!ifsc || ifsc.length !== 11) {
          return NextResponse.json(
            { error: `Invalid IFSC Code for ${item.recipientName}: "${ifsc}". Must be exactly 11 characters (e.g. SBIN0001234).` },
            { status: 400 }
          );
        }
      }
    }

    // Execute through server engine
    const result = await RazorpayXServer.executeBatchPayout({
      batchId,
      idempotencyKey,
      adminEmail,
      organizationId,
      items,
      title,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Failed to execute payout batch';
    console.error('[API /api/payments/razorpayx/batch/execute] Execution error:', error);

    // If race-condition lock conflict, return HTTP 409 Conflict
    if (errorMsg.includes('Race condition prevented') || errorMsg.includes('already locked') || errorMsg.includes('conflict')) {
      return NextResponse.json(
        { error: errorMsg, code: 'RACE_CONDITION_PREVENTED' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}
