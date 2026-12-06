import type { Timestamp } from 'firebase/firestore';

export interface Site {
  id: string;
  organizationId?: string;
  name: string;
  address?: string;
  supervisorId?: string;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number; // Default: 150 meters
  checkInToken?: string; // Non-guessable site check-in token e.g. st_site_abc123
  active: boolean;

  // Site Budget & Cash P&L Fields
  code?: string;                     // e.g. "CYBER-8", "DLF-HORIZON"
  clientName?: string;               // e.g. "Nexus Global Tech", "Singhania Legal LLP"
  projectSize?: string;              // e.g. "8,500 sq ft turnkey"
  tradeCategory?: string;            // e.g. "Carpentry & Woodwork", "Electrical & Plumbing"
  contractBookingAmount?: number;     // Total Contract Booking base amount (Excl. GST) in ₹
  gstRate?: number;                   // Tax / GST rate in % (default 18%)
  gstAmount?: number;                 // Calculated GST tax amount in ₹ (on base contract)
  profitMarginType?: 'percent' | 'amount'; // Profit margin input mode (% of base or fixed ₹)
  profitMarginValue?: number;         // Entered profit margin value (% or ₹)
  profitMarginAmount?: number;        // Target profit margin in ₹ calculated on Base (Excl. GST)
  targetBudget?: number;              // Target internal cost budget in ₹
  clientCashReceived?: number;        // Milestone cash collected from client in ₹

  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SiteAssignment {
  id: string;
  workerId: string;
  siteId: string;
  startDate: string; // ISO Date String: YYYY-MM-DD
  endDate?: string;  // ISO Date String: YYYY-MM-DD
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
