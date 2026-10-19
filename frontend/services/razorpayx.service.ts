import {
  setDoc,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { OrgContextService } from './org-context.service';
import { WorkersService } from './workers.service';
import type {
  PayoutBatch,
  PayoutBatchItem,
  RazorpayXConfigStatus,
  RazorpayXPayoutRequest,
  RazorpayXBatchExecuteResponse,
  PayoutAccountDetails,
} from '@/types/razorpayx';

const BATCHES_COLLECTION = 'payoutBatches';

export class RazorpayXService {
  /**
   * Fetches RazorpayX connection status and balance from the server API.
   */
  public static async getStatus(): Promise<RazorpayXConfigStatus> {
    try {
      const res = await fetch('/api/payments/razorpayx/status');
      if (!res.ok) throw new Error('Failed to retrieve status');
      return await res.json();
    } catch (err) {
      console.warn('[RazorpayXService] getStatus error:', err);
      return {
        isLiveConfigured: false,
        isSimulation: true,
        accountNumber: 'SIM-ACC-789012',
        balance: 500000,
        currency: 'INR',
        canExecuteLive: false,
        environmentMessage: 'Defaulting to local simulation mode.',
      };
    }
  }

  /**
   * Atomically executes a payout batch via server endpoint with idempotency protection.
   */
  public static async executeBatch(params: {
    batchId: string;
    idempotencyKey: string;
    items: PayoutBatchItem[];
    title?: string;
    adminEmail?: string;
    organizationId?: string;
  }): Promise<RazorpayXBatchExecuteResponse> {
    const res = await fetch('/api/payments/razorpayx/batch/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to execute payout batch');
    }

    // Save/update execution state in Firestore
    try {
      const orgId = params.organizationId || OrgContextService.getOrgId();
      const docRef = OrgContextService.getDocRef(BATCHES_COLLECTION, params.batchId, orgId);
      await setDoc(
        docRef,
        {
          id: params.batchId,
          title: params.title || `Batch Payout ${new Date().toLocaleDateString()}`,
          organizationId: orgId,
          status: data.status,
          isSimulation: data.isSimulation,
          totalRecipients: params.items.length,
          totalAmount: data.totalAmount,
          processedCount: data.processedCount,
          failedCount: data.failedCount,
          items: data.items,
          executedAt: serverTimestamp(),
          executedBy: params.adminEmail || 'Owner Admin',
          ledgerEntryIds: data.ledgerEntryIds || [],
        },
        { merge: true }
      );
    } catch (saveErr) {
      console.warn('[RazorpayXService] Failed to record batch doc:', saveErr);
    }

    return data;
  }

  /**
   * Executes a direct single payout to an individual worker or supervisor.
   */
  public static async executeSinglePayout(params: RazorpayXPayoutRequest): Promise<{ success: boolean; item: PayoutBatchItem; isSimulation: boolean; message: string }> {
    const res = await fetch('/api/payments/razorpayx/payout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to dispatch single payout');
    }

    return data;
  }

  /**
   * Fetches historical payout batches from Firestore.
   */
  public static async getBatches(orgId?: string): Promise<PayoutBatch[]> {
    const targetOrg = orgId || OrgContextService.getOrgId();
    try {
      const docs = await OrgContextService.getDocsWithFallback(
        BATCHES_COLLECTION,
        [orderBy('executedAt', 'desc')],
        targetOrg
      );
      return docs as PayoutBatch[];
    } catch (e) {
      try {
        const docs = await OrgContextService.getDocsWithFallback(BATCHES_COLLECTION, [], targetOrg);
        return docs as PayoutBatch[];
      } catch (err) {
        console.warn('[RazorpayXService] getBatches error:', err);
        return [];
      }
    }
  }

  /**
   * Saves or updates a worker's payout details (UPI ID, Bank Account Number, IFSC).
   */
  public static async updateWorkerPayoutDetails(
    workerId: string,
    details: PayoutAccountDetails,
    orgId?: string
  ): Promise<void> {
    const targetOrg = orgId || OrgContextService.getOrgId();
    const cleanUpi = details.vpaAddress?.trim() || '';
    await WorkersService.updateWorker(
      workerId,
      {
        payoutDetails: details,
        ...(cleanUpi ? { upiId: cleanUpi } : {}),
      },
      targetOrg
    );
  }

  /**
   * Validates UPI ID format (e.g. 9876543210@paytm, worker@oksbi, name@upi).
   */
  public static isValidUpi(upi: string): boolean {
    if (!upi) return false;
    const clean = upi.trim();
    return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9]{2,64}$/.test(clean);
  }

  /**
   * Validates Indian Bank IFSC code format (e.g. SBIN0001234, HDFC0000001).
   */
  public static isValidIfsc(ifsc: string): boolean {
    if (!ifsc) return false;
    const clean = ifsc.trim().toUpperCase();
    return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean);
  }

  /**
   * Validates Indian Bank Account Number format (9 to 18 digits).
   */
  public static isValidAccountNumber(acc: string): boolean {
    if (!acc) return false;
    const clean = acc.trim();
    return /^\d{9,18}$/.test(clean);
  }

  /**
   * Generates a collision-resistant idempotency key.
   */
  public static generateIdempotencyKey(prefix: string = 'payout'): string {
    const random = Math.random().toString(36).substring(2, 10);
    return `${prefix}_${Date.now()}_${random}`;
  }
}
