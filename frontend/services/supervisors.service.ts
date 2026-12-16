import {
  addDoc,
  updateDoc,
  deleteDoc,
  orderBy,
  serverTimestamp,
  collection,
  collectionGroup,
  getDocs,
  query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { normalizeWhatsAppNumber } from '@/lib/formatters';
import { OrgContextService, DEFAULT_ORG_ID } from './org-context.service';
import type { Supervisor } from '@/types/supervisor';

const COLLECTION_NAME = 'supervisors';

const matchesSupervisorNumber = (
  record: { active?: boolean; whatsappNumber?: string; phone?: string },
  normalized: string,
  target10: string
): boolean => {
  if (record.active === false) return false;
  const wa = normalizeWhatsAppNumber(record.whatsappNumber || '');
  const phone = normalizeWhatsAppNumber(record.phone || '');
  const wa10 = wa.replace(/\D/g, '').slice(-10);
  const phone10 = phone.replace(/\D/g, '').slice(-10);

  return (
    wa === normalized ||
    phone === normalized ||
    (target10.length === 10 && (wa10 === target10 || phone10 === target10))
  );
};

export class SupervisorsService {
  public static async getSupervisors(orgId?: string): Promise<Supervisor[]> {
    const targetOrg = orgId || OrgContextService.getOrgId();
    let docs: any[] = [];
    try {
      docs = await OrgContextService.getDocsWithFallback(
        COLLECTION_NAME,
        [orderBy('createdAt', 'desc')],
        targetOrg
      );
    } catch (e) {
      docs = await OrgContextService.getDocsWithFallback(
        COLLECTION_NAME,
        [],
        targetOrg
      );
    }

    const result = docs.map((d) => ({
      id: d.id,
      ...d,
    })) as Supervisor[];

    return result;
  }

  public static async getSupervisorById(id: string, orgId?: string): Promise<Supervisor | null> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    if (!res.data) return null;
    return { id, ...res.data } as Supervisor;
  }

  public static async getSupervisorByWhatsAppNumber(
    rawNumber: string,
    orgId?: string
  ): Promise<Supervisor | null> {
    const normalized = normalizeWhatsAppNumber(rawNumber);
    if (!normalized) return null;

    const target10 = normalized.replace(/\D/g, '').slice(-10);

    // Scoped lookup when caller explicitly specifies an organizationId
    if (orgId) {
      const scoped = await this.getSupervisors(orgId);
      const match = scoped.find((s) => matchesSupervisorNumber(s, normalized, target10));
      if (match) return match;
    } else {
      // Multi-tenant lookup across all active organizations (ignoring legacy DEFAULT_ORG_ID / org_primary)
      try {
        const cgSnap = await getDocs(collectionGroup(db, COLLECTION_NAME));
        for (const d of cgSnap.docs) {
          const data = d.data() as Omit<Supervisor, 'id'> & { organizationId?: string; orgId?: string };
          const parentOrgId =
            d.ref.parent.parent?.parent?.id === 'organizations' ? d.ref.parent.parent.id : '';
          const docOrgId = data.organizationId || data.orgId || parentOrgId;
          if (!docOrgId || docOrgId === DEFAULT_ORG_ID) continue;

          if (matchesSupervisorNumber(data, normalized, target10)) {
            return {
              id: d.id,
              ...data,
              organizationId: docOrgId,
            } as Supervisor;
          }
        }
      } catch (cgErr) {
        console.warn('[SupervisorsService] collectionGroup lookup fallback to organizations scan:', cgErr);
        try {
          const orgsSnap = await getDocs(collection(db, 'organizations'));
          for (const orgDoc of orgsSnap.docs) {
            if (orgDoc.id === DEFAULT_ORG_ID) continue;
            const supSnap = await getDocs(collection(db, 'organizations', orgDoc.id, COLLECTION_NAME));
            for (const d of supSnap.docs) {
              const data = d.data() as Omit<Supervisor, 'id'> & { organizationId?: string; orgId?: string };
              if (matchesSupervisorNumber(data, normalized, target10)) {
                return {
                  id: d.id,
                  ...data,
                  organizationId: data.organizationId || data.orgId || orgDoc.id,
                } as Supervisor;
              }
            }
          }
        } catch (orgScanErr) {
          console.warn('[SupervisorsService] Organizations scan error:', orgScanErr);
        }
      }
    }

    // Fallback: Global lookup in root `users` collection by WhatsApp/Phone number (admin/owner accounts)
    try {
      const usersColRef = collection(db, 'users');
      const usersSnap = await getDocs(query(usersColRef));
      const matchingUserDoc = usersSnap.docs.find((d) => {
        const u = d.data();
        const userOrgId = u.organizationId || '';
        if (orgId && userOrgId && userOrgId !== orgId) return false;
        return matchesSupervisorNumber(
          { active: true, whatsappNumber: u.whatsappNumber || u.phone, phone: u.phone },
          normalized,
          target10
        );
      });

      if (matchingUserDoc) {
        const uData = matchingUserDoc.data();
        return {
          id: matchingUserDoc.id,
          name: uData.displayName || 'Contractor Admin',
          whatsappNumber: uData.whatsappNumber || normalized,
          phone: uData.phone || normalized,
          organizationId: uData.organizationId || orgId || OrgContextService.getOrgId(),
          active: true,
          createdAt: uData.createdAt || new Date().toISOString(),
          updatedAt: uData.updatedAt || new Date().toISOString(),
        } as Supervisor;
      }
    } catch (err) {
      console.warn('[SupervisorsService] Global users lookup error:', err);
    }

    return null;
  }

  /**
   * Alias and fallback for supervisor lookup by phone or WhatsApp number.
   */
  public static async getSupervisorByPhone(
    rawNumber: string,
    orgId?: string
  ): Promise<Supervisor | null> {
    return await this.getSupervisorByWhatsAppNumber(rawNumber, orgId);
  }

  public static async createSupervisor(
    data: {
      name: string;
      phone?: string;
      whatsappNumber: string;
      email?: string;
    },
    orgId?: string
  ): Promise<string> {
    const colRef = OrgContextService.getCollection(COLLECTION_NAME, orgId);
    const now = serverTimestamp();
    const normalizedNumber = normalizeWhatsAppNumber(data.whatsappNumber);

    const docRef = await addDoc(colRef, {
      organizationId: orgId || OrgContextService.getOrgId(),
      name: data.name.trim(),
      phone: data.phone?.trim() || normalizedNumber,
      whatsappNumber: normalizedNumber,
      email: data.email?.trim() || '',
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    return docRef.id;
  }

  public static async updateSupervisor(
    id: string,
    data: Partial<Omit<Supervisor, 'id' | 'createdAt' | 'updatedAt'>>,
    orgId?: string
  ): Promise<void> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    const updateData: Record<string, any> = {
      ...data,
      updatedAt: serverTimestamp(),
    };

    if (data.whatsappNumber) {
      updateData.whatsappNumber = normalizeWhatsAppNumber(data.whatsappNumber);
    }

    await updateDoc(res.ref, updateData);
  }

  public static async toggleSupervisorActive(
    id: string,
    active: boolean,
    orgId?: string
  ): Promise<void> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    await updateDoc(res.ref, {
      active,
      updatedAt: serverTimestamp(),
    });
  }

  public static async deleteSupervisor(id: string, orgId?: string): Promise<void> {
    const res = await OrgContextService.getDocWithFallback(COLLECTION_NAME, id, orgId);
    await deleteDoc(res.ref);
  }
}
