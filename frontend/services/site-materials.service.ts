import {
  addDoc,
  updateDoc,
  deleteDoc,
  orderBy,
  where,
  QueryConstraint,
  serverTimestamp,
} from 'firebase/firestore';
import { OrgContextService } from './org-context.service';
import { PaymentLedgerService } from './payment-ledger.service';
import type { SiteMaterialInward } from '@/types/material';

const COLLECTION_NAME = 'siteMaterialInward';

export class SiteMaterialsService {
  /**
   * Retrieves all material inward entries matching optional filters.
   */
  public static async getMaterialInwards(
    filters?: {
      siteId?: string;
      date?: string;
      startDate?: string;
      endDate?: string;
    },
    orgId?: string
  ): Promise<SiteMaterialInward[]> {
    const targetOrg = orgId || OrgContextService.getOrgId();
    const constraints: QueryConstraint[] = [];

    if (filters?.siteId) {
      constraints.push(where('siteId', '==', filters.siteId));
    }
    if (filters?.date) {
      constraints.push(where('date', '==', filters.date));
    }

    if (!filters?.siteId && !filters?.date) {
      constraints.push(orderBy('date', 'desc'));
    }

    const docs = await OrgContextService.getDocsWithFallback(
      COLLECTION_NAME,
      constraints,
      targetOrg
    );

    let entries = docs.map((d) => ({
      id: d.id,
      ...d,
    })) as SiteMaterialInward[];

    // In-memory date range filter if provided
    if (filters?.startDate) {
      entries = entries.filter((e) => e.date >= (filters.startDate as string));
    }
    if (filters?.endDate) {
      entries = entries.filter((e) => e.date <= (filters.endDate as string));
    }

    // Sort descending by date, then time or creation
    return entries.sort((a, b) => {
      const cmpDate = (b.date || '').localeCompare(a.date || '');
      if (cmpDate !== 0) return cmpDate;
      return (b.time || '').localeCompare(a.time || '');
    });
  }

  /**
   * Records a new material delivery / inward into the site register.
   * Also synchronizes with PaymentLedger under category 'material'.
   */
  public static async recordMaterialInward(
    data: {
      siteId: string;
      siteName: string;
      date: string; // YYYY-MM-DD
      time?: string;
      materialName: string;
      category?: string;
      quantity: string;
      unitRate?: number;
      amount: number;
      vendorName: string;
      challanNumber?: string;
      vehicleNumber?: string;
      receivedBy?: string;
      paymentStatus?: 'paid' | 'credit' | 'partial';
      notes?: string;
      receiptPhotoUrl?: string;
      paymentLedgerId?: string;
      syncToLedger?: boolean;
    },
    orgId?: string
  ): Promise<string> {
    const targetOrg = orgId || OrgContextService.getOrgId();
    const colRef = OrgContextService.getCollection(COLLECTION_NAME, targetOrg);
    const now = serverTimestamp();

    const docRef = await addDoc(colRef, {
      organizationId: targetOrg,
      siteId: data.siteId,
      siteName: data.siteName,
      date: data.date,
      time: data.time || '',
      materialName: data.materialName.trim(),
      category: data.category?.trim() || 'General Material',
      quantity: data.quantity.trim(),
      unitRate: typeof data.unitRate === 'number' ? data.unitRate : null,
      amount: Number(data.amount) || 0,
      vendorName: data.vendorName.trim(),
      challanNumber: data.challanNumber?.trim() || '',
      vehicleNumber: data.vehicleNumber?.trim() || '',
      receivedBy: data.receivedBy?.trim() || '',
      paymentStatus: data.paymentStatus || 'paid',
      notes: data.notes?.trim() || '',
      receiptPhotoUrl: data.receiptPhotoUrl || '',
      paymentLedgerId: data.paymentLedgerId || '',
      createdAt: now,
      updatedAt: now,
    });

    // Optionally synchronize entry to paymentLedger if amount > 0
    if (data.syncToLedger !== false && data.amount > 0) {
      try {
        await PaymentLedgerService.recordPayment({
          paidTo: data.vendorName.trim(),
          siteId: data.siteId,
          siteName: data.siteName,
          amount: data.amount,
          category: 'material',
          paymentMethod: data.paymentStatus === 'paid' ? 'bank_transfer' : 'cash',
          paymentDate: data.date,
          paymentTime: data.time,
          notes: `Material Inward: ${data.materialName} (${data.quantity})${data.challanNumber ? ` | Challan: ${data.challanNumber}` : ''}${data.vehicleNumber ? ` | Vehicle: ${data.vehicleNumber}` : ''}`,
          recordedBy: 'Material Inward Register',
        });
      } catch (ledgerErr) {
        console.warn('[SiteMaterialsService] Could not auto-sync to paymentLedger:', ledgerErr);
      }
    }

    return docRef.id;
  }

  /**
   * Updates an existing material inward entry (e.g. changing assigned site or details).
   */
  public static async updateMaterialInward(
    id: string,
    updates: Partial<SiteMaterialInward>,
    orgId?: string
  ): Promise<void> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    if (res.ref) {
      await updateDoc(res.ref, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    }
  }

  /**
   * Deletes a material inward entry.
   */
  public static async deleteMaterialInward(id: string, orgId?: string): Promise<void> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    if (res.ref) {
      await deleteDoc(res.ref);
    }
  }
}
