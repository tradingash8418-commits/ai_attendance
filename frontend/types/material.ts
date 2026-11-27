import type { Timestamp } from 'firebase/firestore';

export interface SiteMaterialInward {
  id: string;
  organizationId?: string;
  siteId: string;
  siteName: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM AM/PM
  materialName: string; // e.g. "Cement Ultratech 53 Grade", "TMT Steel 12mm", "River Sand"
  category?: string; // e.g. "Cement & Aggregates", "Steel & Iron", "Bricks & Blocks", "Tiles & Flooring", "Electrical & Plumbing", "Paint & Chemical", "General Hardware"
  quantity: string; // e.g. "50 Bags", "2.5 Tons", "1 Dumper", "2000 Pcs"
  unitRate?: number; // Optional rate per unit in ₹
  amount: number; // Total amount in ₹
  vendorName: string; // Supplier / Hardware store name
  challanNumber?: string; // Delivery challan / invoice number
  vehicleNumber?: string; // Transport truck / tempo registration number
  receivedBy?: string; // Site supervisor / in-charge who verified unloading
  paymentStatus: 'paid' | 'credit' | 'partial'; // Payment clearance state
  notes?: string;
  receiptPhotoUrl?: string; // Delivery challan / bill photo
  paymentLedgerId?: string; // Linked payment ledger entry ID
  createdAt?: Timestamp | any;
  updatedAt?: Timestamp | any;
}
