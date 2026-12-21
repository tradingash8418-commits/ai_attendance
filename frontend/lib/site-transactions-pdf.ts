import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isClientMilestoneReceipt } from '@/services/payment-ledger.service';
import { getTodayDateString, getWorkerDisplayName } from '@/lib/formatters';
import type { Site } from '@/types/site';
import type { PaymentLedgerEntry } from '@/types/payment';
import type { SiteMaterialInward } from '@/types/material';
import type { AttendanceRecord } from '@/types/attendance';
import type { Worker } from '@/types/worker';

export interface SiteTransactionPdfRow {
  id: string;
  date: string;
  time?: string;
  type: 'Receipt' | 'Expense' | 'Material';
  categoryLabel: string;
  partyAndParticulars: string;
  methodOrRef: string;
  creditAmount: number;
  debitAmount: number;
  notes?: string;
}

export interface GenerateSiteTransactionsPdfOptions {
  site: Site;
  payments: PaymentLedgerEntry[];
  materialInwards: SiteMaterialInward[];
  attendanceRecords?: AttendanceRecord[];
  workers?: Worker[];
  organizationName?: string;
  includeAttendance?: boolean;
  mode?: 'download' | 'print';
}

const formatInrPdf = (amount: number): string => {
  const rounded = Math.round(Number(amount) || 0);
  const absFormatted = new Intl.NumberFormat('en-IN').format(Math.abs(rounded));
  return `${rounded < 0 ? '-' : ''}Rs. ${absFormatted}`;
};

const formatCategoryLabel = (p: PaymentLedgerEntry): string => {
  if (isClientMilestoneReceipt(p)) return 'Client Milestone';
  switch (p.category) {
    case 'material':
    case 'vendor':
      return 'Material / Vendor';
    case 'wage':
      return 'Labour Wage';
    case 'advance':
      return 'Worker Advance';
    case 'equipment':
      return 'Contractor / Equip.';
    case 'kharcha':
      return 'Site Petty';
    case 'travelling':
      return 'Travelling';
    case 'deduction':
      return 'Deduction / Adj.';
    case 'other':
      return 'Other Expense';
    default:
      return String(p.category || 'Expense').toUpperCase();
  }
};

const sanitizeFilenamePart = (val: string): string =>
  (val || 'Site')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Site';

/**
 * Builds a clean, deduplicated chronological list of all site transactions
 * (client receipts, vendor/worker/site ledger entries, and standalone material inwards)
 * shared by both the UI ledger view and the client PDF exporter.
 */
export function buildSiteTransactionRows(
  site: Site,
  payments: PaymentLedgerEntry[],
  materialInwards: SiteMaterialInward[]
): SiteTransactionPdfRow[] {
  const siteId = site.id;
  const siteNameNorm = (site.name || '').trim().toLowerCase();

  const matchesSite = (entrySiteId?: string, entrySiteName?: string) => {
    if (entrySiteId && entrySiteId === siteId) return true;
    if (entrySiteName && siteNameNorm && entrySiteName.trim().toLowerCase() === siteNameNorm) {
      return true;
    }
    return false;
  };

  const sitePayments = payments.filter((p) => matchesSite(p.siteId, p.siteName));
  const siteInwards = materialInwards.filter((m) => matchesSite(m.siteId, m.siteName));

  // Map linked material inwards by paymentLedgerId / materialInwardId to enrich particulars without double-counting
  const inwardByLedgerId = new Map<string, SiteMaterialInward>();
  const inwardById = new Map<string, SiteMaterialInward>();
  siteInwards.forEach((inw) => {
    inwardById.set(inw.id, inw);
    if (inw.paymentLedgerId) inwardByLedgerId.set(inw.paymentLedgerId, inw);
  });

  const usedInwardIds = new Set<string>();
  const rows: SiteTransactionPdfRow[] = [];

  sitePayments.forEach((p) => {
    const isReceipt = isClientMilestoneReceipt(p);
    const linkedInward =
      (p.materialInwardId ? inwardById.get(p.materialInwardId) : undefined) ||
      inwardByLedgerId.get(p.id);
    if (linkedInward) {
      usedInwardIds.add(linkedInward.id);
    }

    const primaryParty = isReceipt
      ? p.paidTo || `Client: ${site.clientName || site.name}`
      : p.workerName || p.paidTo || 'Payee';

    const detailParts: string[] = [primaryParty];
    if (linkedInward) {
      const matDesc = [linkedInward.materialName, linkedInward.quantity].filter(Boolean).join(' ');
      if (matDesc) detailParts.push(`(${matDesc})`);
    }
    if (p.notes) {
      const cleanedNotes = p.notes.replace(/^Client Milestone Receipt:\s*/i, '').trim();
      if (cleanedNotes && !cleanedNotes.startsWith('A/C:') && cleanedNotes !== primaryParty) {
        detailParts.push(`- ${cleanedNotes}`);
      }
    }

    const methodStr = (p.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();
    const refPart = p.transactionRef
      ? `Ref: ${p.transactionRef}`
      : linkedInward?.challanNumber
        ? `Challan: ${linkedInward.challanNumber}`
        : '';

    rows.push({
      id: `pay_${p.id}`,
      date: p.paymentDate || '',
      time: p.paymentTime || '',
      type: isReceipt ? 'Receipt' : 'Expense',
      categoryLabel: formatCategoryLabel(p),
      partyAndParticulars: detailParts.join(' '),
      methodOrRef: [methodStr, refPart].filter(Boolean).join(' | '),
      creditAmount: isReceipt ? Math.round(Number(p.amount) || 0) : 0,
      debitAmount: isReceipt ? 0 : Math.round(Number(p.amount) || 0),
      notes: p.notes,
    });
  });

  // Add standalone material inwards (e.g. challans logged directly in Material Imports without a duplicate ledger entry)
  siteInwards.forEach((inw) => {
    if (usedInwardIds.has(inw.id)) return;
    const particulars = [
      inw.vendorName || 'Supplier',
      '-',
      inw.materialName,
      inw.quantity ? `(${inw.quantity})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const refParts = [
      (inw.paymentStatus || 'paid').toUpperCase(),
      inw.challanNumber ? `Challan: ${inw.challanNumber}` : '',
      inw.vehicleNumber ? `Veh: ${inw.vehicleNumber}` : '',
    ].filter(Boolean);

    rows.push({
      id: `inw_${inw.id}`,
      date: inw.date || '',
      type: 'Material',
      categoryLabel: inw.category || 'Material Inward',
      partyAndParticulars: particulars,
      methodOrRef: refParts.join(' | '),
      creditAmount: 0,
      debitAmount: Math.round(Number(inw.amount) || 0),
      notes: inw.notes,
    });
  });

  // Sort chronologically newest first, breaking ties by type
  return rows.sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.time || '').localeCompare(a.time || '');
  });
}

/**
 * Generates an Excel-sheet-style PDF statement of a site's transactions for client sharing.
 * Pure programmatic vector PDF — never captures web UI chrome, sidebars, or buttons.
 */
export function generateSiteTransactionsPdf(options: GenerateSiteTransactionsPdfOptions): void {
  const {
    site,
    payments,
    materialInwards,
    attendanceRecords = [],
    workers = [],
    organizationName,
    includeAttendance = true,
    mode = 'download',
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182mm on A4
  const todayStr = getTodayDateString();

  const rows = buildSiteTransactionRows(site, payments, materialInwards);
  const totalLedgerCredit = rows.reduce((sum, r) => sum + r.creditAmount, 0);
  const totalLedgerDebit = rows.reduce((sum, r) => sum + r.debitAmount, 0);

  // Compute site attendance wages for summary & optional schedule
  const workerMap = new Map<string, Worker>();
  workers.forEach((w) => {
    workerMap.set(w.id, w);
    if (w.workerCode) workerMap.set(w.workerCode, w);
  });

  const siteAttendance = attendanceRecords
    .filter((a) => a.siteId === site.id)
    .slice()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const totalAttendanceWages = siteAttendance.reduce((sum, a) => {
    const w = workerMap.get(a.workerId);
    const rate = typeof w?.dailyRate === 'number' && w.dailyRate > 0 ? w.dailyRate : 0;
    const hajri = typeof a.hajri === 'number' ? a.hajri : 0;
    return sum + Math.round(hajri * rate);
  }, 0);

  const contractBase = typeof site.contractBookingAmount === 'number' && site.contractBookingAmount > 0
    ? site.contractBookingAmount
    : 0;
  const gstRate = typeof site.gstRate === 'number' && site.gstRate >= 0 ? site.gstRate : 18;
  const gstAmount = contractBase > 0 ? Math.round(contractBase * (gstRate / 100)) : 0;
  const grossContract = contractBase + gstAmount;
  const clientCollected = typeof site.clientCashReceived === 'number' && site.clientCashReceived > 0
    ? site.clientCashReceived
    : totalLedgerCredit;
  const pendingReceivable = contractBase > 0 ? Math.max(0, contractBase - clientCollected) : 0;
  const netCashBalance = clientCollected - totalLedgerDebit;

  // 1. Top Statement Header Bar (Spreadsheet Title Band)
  doc.setFillColor(26, 31, 54); // #1a1f36 slate
  doc.rect(margin, 12, contentWidth, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('SITE TRANSACTION STATEMENT', margin + 4, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const subTitleParts = [
    organizationName || 'Project Financial Statement',
    site.code ? `Code: ${site.code}` : '',
    `Generated: ${todayStr}`,
  ].filter(Boolean);
  doc.text(subTitleParts.join('   |   '), margin + 4, 24.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text((site.name || 'Site').toUpperCase(), pageWidth - margin - 4, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Client: ${site.clientName || 'N/A'}`, pageWidth - margin - 4, 24.5, { align: 'right' });

  // 2. Site & Financial Summary Excel Grid
  autoTable(doc, {
    startY: 31,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [26, 31, 54],
    },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
      1: { cellWidth: 49, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 44, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
      3: { cellWidth: 47, halign: 'right', fontStyle: 'bold' },
    },
    body: [
      [
        'Site / Location',
        [site.name, site.address].filter(Boolean).join(' - ') || 'N/A',
        'Project Scope',
        site.projectSize || site.tradeCategory || 'Turnkey Project',
      ],
      [
        'Contract Base (Excl. GST)',
        contractBase > 0 ? formatInrPdf(contractBase) : 'Not Configured',
        'Client Receipts Collected',
        formatInrPdf(clientCollected),
      ],
      [
        `Tax / GST (${gstRate}%)`,
        contractBase > 0 ? formatInrPdf(gstAmount) : '-',
        'Pending Receivable (Base)',
        contractBase > 0 ? formatInrPdf(pendingReceivable) : '-',
      ],
      [
        `Gross Value (Incl. ${gstRate}% GST)`,
        contractBase > 0 ? formatInrPdf(grossContract) : '-',
        'Total Recorded Outflows',
        formatInrPdf(totalLedgerDebit),
      ],
      [
        'Transactions Count',
        `${rows.length} Entries (${site.active ? 'Active Site' : 'Archived'})`,
        'Net Cash Balance (Rec - Out)',
        formatInrPdf(netCashBalance),
      ],
    ],
    didParseCell: (data) => {
      // Left-align text metadata rows
      if (data.row.index === 0 && (data.column.index === 1 || data.column.index === 3)) {
        data.cell.styles.halign = 'left';
        data.cell.styles.fontStyle = 'normal';
      }
      if (data.row.index === 1 && data.column.index === 3) {
        data.cell.styles.textColor = [0, 135, 90];
      }
      if (data.row.index === 3 && data.column.index === 3) {
        data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.row.index === 4 && data.column.index === 3) {
        data.cell.styles.textColor = netCashBalance >= 0 ? [0, 135, 90] : [185, 28, 28];
      }
    },
  });

  const afterSummaryY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 6 : 80;

  // Section 1 Heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(26, 31, 54);
  doc.text(`TRANSACTION LEDGER (${rows.length} ENTRIES)`, margin, afterSummaryY);

  // 3. Main Excel-Style Transactions Sheet
  const tableBody = rows.length > 0
    ? rows.map((r, idx) => [
        String(idx + 1),
        r.date || '-',
        r.type,
        r.categoryLabel,
        r.partyAndParticulars,
        r.methodOrRef || '-',
        r.creditAmount > 0 ? formatInrPdf(r.creditAmount) : '-',
        r.debitAmount > 0 ? formatInrPdf(r.debitAmount) : '-',
      ])
    : [['-', '-', '-', '-', 'No financial transactions recorded for this site yet.', '-', '-', '-']];

  autoTable(doc, {
    startY: afterSummaryY + 2.5,
    margin: { left: margin, right: margin, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'left',
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.2,
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.1,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle',
      overflow: 'linebreak',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 20 },
      2: { cellWidth: 15 },
      3: { cellWidth: 24 },
      4: { cellWidth: 50 },
      5: { cellWidth: 24 },
      6: { cellWidth: 20, halign: 'right' },
      7: { cellWidth: 20, halign: 'right' },
    },
    head: [[
      '#',
      'Date',
      'Type',
      'Category',
      'Party / Particulars',
      'Mode / Ref',
      'Credit (+)',
      'Debit (-)',
    ]],
    body: tableBody,
    foot: [[
      '',
      '',
      '',
      '',
      'TOTAL STATEMENT SUMMARY',
      `Net: ${formatInrPdf(totalLedgerCredit - totalLedgerDebit)}`,
      formatInrPdf(totalLedgerCredit),
      formatInrPdf(totalLedgerDebit),
    ]],
    didParseCell: (data) => {
      if (data.section === 'head' && (data.column.index === 6 || data.column.index === 7)) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'foot' && (data.column.index === 6 || data.column.index === 7)) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.column.index === 6 && data.cell.raw !== '-') {
        data.cell.styles.textColor = [0, 135, 90];
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.section === 'body' && data.column.index === 7 && data.cell.raw !== '-') {
        data.cell.styles.textColor = [185, 28, 28];
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.section === 'body' && data.column.index === 2) {
        if (data.cell.raw === 'Receipt') data.cell.styles.textColor = [0, 135, 90];
        else data.cell.styles.textColor = [51, 65, 85];
      }
    },
  });

  // 4. Optional Labour Attendance & Calculated Wage Schedule (when shifts exist)
  if (includeAttendance && siteAttendance.length > 0) {
    const afterLedgerY = (doc as any).lastAutoTable?.finalY
      ? (doc as any).lastAutoTable.finalY + 8
      : 160;
    const totalHajri = siteAttendance.reduce(
      (sum, a) => sum + (typeof a.hajri === 'number' ? a.hajri : 0),
      0
    );

    const startNewPage = afterLedgerY > 245;
    if (startNewPage) {
      doc.addPage();
    }
    const sectionY = startNewPage ? 16 : afterLedgerY;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(26, 31, 54);
    doc.text(
      `LABOUR ATTENDANCE & WAGE SCHEDULE (${siteAttendance.length} SHIFTS)`,
      margin,
      sectionY
    );

    autoTable(doc, {
      startY: sectionY + 2.5,
      margin: { left: margin, right: margin, bottom: 16 },
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8.2,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [30, 41, 59],
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 22 },
        2: { cellWidth: 56 },
        3: { cellWidth: 24 },
        4: { cellWidth: 22, halign: 'right' },
        5: { cellWidth: 24, halign: 'right' },
        6: { cellWidth: 24, halign: 'right' },
      },
      head: [['#', 'Date', 'Worker Name / Code', 'Hours', 'Hajri', 'Daily Rate', 'Earned Wage']],
      body: siteAttendance.map((a, idx) => {
        const workerObj = workerMap.get(a.workerId);
        const hajriVal = typeof a.hajri === 'number' ? a.hajri : 0;
        const rate = typeof workerObj?.dailyRate === 'number' && workerObj.dailyRate > 0 ? workerObj.dailyRate : 0;
        const wage = Math.round(hajriVal * rate);
        return [
          String(idx + 1),
          a.date || '-',
          workerObj ? getWorkerDisplayName(workerObj) : a.workerId,
          a.workedHours || 'In Progress',
          hajriVal.toFixed(1),
          rate > 0 ? formatInrPdf(rate) : 'Unset',
          formatInrPdf(wage),
        ];
      }),
      foot: [[
        '',
        '',
        'TOTAL LABOUR SCHEDULE',
        `${siteAttendance.length} shifts`,
        totalHajri.toFixed(1),
        '',
        formatInrPdf(totalAttendanceWages),
      ]],
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 4) {
          data.cell.styles.halign = 'right';
        }
      },
    });
  }

  // 5. Add Page Numbers & Document Footer on Every Page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const footerY = doc.internal.pageSize.getHeight() - 8;
    doc.text(
      `${site.name || 'Site'} - Financial Transaction Statement | Generated ${todayStr}`,
      margin,
      footerY
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, footerY, { align: 'right' });
  }

  const filename = `${sanitizeFilenamePart(site.name)}_Transactions_${todayStr}.pdf`;

  if (mode === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    const win = window.open(blobUrl, '_blank');
    if (!win) {
      doc.save(filename);
    }
    return;
  }

  doc.save(filename);
}
