export type RazorpayXAccountType = 'vpa' | 'bank_account';

export type RazorpayXPayoutMode = 'UPI' | 'IMPS' | 'NEFT' | 'RTGS';

export type RazorpayXPayoutPurpose = 'payout' | 'salary' | 'advance' | 'bonus' | 'kharcha' | 'vendor' | 'refund';

export type RazorpayXPayoutStatus =
  | 'queued'
  | 'pending'
  | 'processing'
  | 'processed'
  | 'reversed'
  | 'cancelled'
  | 'rejected'
  | 'failed';

export type PayoutBatchStatus =
  | 'draft'
  | 'pending_approval'
  | 'processing'
  | 'completed'
  | 'partially_completed'
  | 'failed';

export type RecipientType =
  | 'registered_worker'
  | 'registered_supervisor'
  | 'adhoc_worker'
  | 'adhoc_vendor';

export interface PayoutAccountDetails {
  accountType: RazorpayXAccountType;
  vpaAddress?: string; // UPI ID or UPI Mobile Handle (e.g. 9876543210@paytm, worker@oksbi)
  bankAccountNumber?: string; // 9-18 digit account number
  bankIfsc?: string; // 11-character Indian IFSC code
  bankAccountName?: string; // Account holder / beneficiary name
}

export interface PayoutBatchItem {
  id: string; // Internal unique ID for item within batch
  recipientId?: string; // Worker or Supervisor ID if registered
  recipientType: RecipientType;
  recipientName: string;
  recipientPhone?: string;
  workerCode?: string;
  accountType: RazorpayXAccountType;
  vpaAddress?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankAccountName?: string;
  amount: number; // in INR (Rupees)
  category: 'wage' | 'advance' | 'kharcha' | 'bonus' | 'vendor' | 'material';
  notes?: string;
  status: RazorpayXPayoutStatus;
  payoutId?: string; // RazorpayX Payout ID (pout_...)
  utr?: string; // Bank UTR or UPI Reference ID
  failureReason?: string;
  idempotencyKey: string; // Unique idempotency key per recipient transaction
  executedAt?: string; // ISO String
}

export interface PayoutBatch {
  id: string;
  title: string;
  organizationId: string;
  createdBy: string;
  createdAt: any;
  status: PayoutBatchStatus;
  totalRecipients: number;
  totalAmount: number; // in INR
  processedCount: number;
  failedCount: number;
  lockedBy?: string | null;
  lockedAt?: string | null;
  lockExpiresAt?: number | null; // Epoch ms timestamp for race condition prevention
  idempotencyKey: string;
  isSimulation: boolean;
  items: PayoutBatchItem[];
  notes?: string;
  executedAt?: any;
  executedBy?: string;
}

export interface RazorpayXConfigStatus {
  isLiveConfigured: boolean;
  isSimulation: boolean;
  accountNumber: string; // Masked or simulated account number
  balance: number; // In INR
  currency: string;
  canExecuteLive: boolean;
  environmentMessage: string;
}

export interface RazorpayXPayoutRequest {
  batchId?: string;
  recipientName: string;
  recipientPhone?: string;
  workerId?: string;
  workerCode?: string;
  accountType: RazorpayXAccountType;
  vpaAddress?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankAccountName?: string;
  amount: number; // in INR
  category?: 'wage' | 'advance' | 'kharcha' | 'bonus' | 'vendor';
  notes?: string;
  idempotencyKey: string;
  organizationId?: string;
  adminEmail?: string;
}

export interface RazorpayXBatchExecuteRequest {
  batchId: string;
  idempotencyKey: string;
  adminEmail?: string;
  organizationId?: string;
  items: PayoutBatchItem[];
  title?: string;
}

export interface RazorpayXBatchExecuteResponse {
  success: boolean;
  batchId: string;
  status: PayoutBatchStatus;
  isSimulation: boolean;
  processedCount: number;
  failedCount: number;
  totalAmount: number;
  items: PayoutBatchItem[];
  ledgerEntryIds: string[];
  message: string;
}
