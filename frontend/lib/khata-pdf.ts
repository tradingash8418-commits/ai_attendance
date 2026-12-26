import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isClientMilestoneReceipt, type WorkerKhataSummary } from '@/services/payment-ledger.service';
import { formatTime, getTodayDateString, getWorkerDisplayName, getAttendanceRecordWage, formatPaymentMethodLabel } from '@/lib/formatters';
import type { Worker } from '@/types/worker';
import type { AttendanceRecord } from '@/types/attendance';
import type { PaymentLedgerEntry } from '@/types/payment';

export type PdfOutputMode = 'download' | 'print';

const formatInrPdf = (amount: number): string => {
  const rounded = Math.round(Number(amount) || 0);
  const absFormatted = new Intl.NumberFormat('en-IN').format(Math.abs(rounded));
  return `${rounded < 0 ? '-' : ''}Rs. ${absFormatted}`;
};

const sanitizeFilenamePart = (val: string): string =>
  (val || 'Report')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Report';

const finalizePdfOutput = (doc: jsPDF, filename: string, titleLabel: string, mode: PdfOutputMode) => {
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageCount = doc.getNumberOfPages();
  const todayStr = getTodayDateString();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const footerY = doc.internal.pageSize.getHeight() - 8;
    doc.text(`${titleLabel} | Generated ${todayStr}`, margin, footerY);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, footerY, { align: 'right' });
  }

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
};

const formatPaymentCategoryPdf = (p: PaymentLedgerEntry): string => {
  if (isClientMilestoneReceipt(p)) return 'Client Milestone';
  switch (p.category) {
    case 'advance':
      return 'Worker Advance';
    case 'kharcha':
      return 'Kharcha';
    case 'travelling':
      return 'Travelling';
    case 'wage':
      return 'Wage Settlement';
    case 'material':
      return 'Material';
    case 'vendor':
      return 'Vendor / Supplier';
    case 'equipment':
      return 'Contractor / Equip.';
    default:
      return String(p.category || 'Other').toUpperCase();
  }
};

export interface WorkerLedgerEntryRow {
  date: string;
  entryType: 'WAGE_CREDIT' | 'ADVANCE' | 'TRAVELLING' | 'WAGE_PAID';
  particulars: string;
  siteOrMethod: string;
  credit: number;
  debit: number;
  runningBalance: number;
  isOverwritten?: boolean;
  overrideRemark?: string;
  originalAmount?: number;
}

export interface WorkerSalarySlipPdfOptions {
  worker: Worker;
  periodLabel: string;
  periodStartDate?: string | null;
  dailyRate: number;
  attendanceRecords: AttendanceRecord[];
  payments: PaymentLedgerEntry[];
  siteMap: Map<string, string>;
  siteBreakdown: Array<{
    siteId: string;
    siteName: string;
    shiftsCount?: number;
    hajriCount: number;
    siteEarnings: number;
    pct: number;
  }>;
  totalHajri: number;
  grossEarnings: number;
  totalAdvancesPaid: number;
  totalWagesPaid: number;
  openingBalance?: number;
  closingBalance?: number;
  netPayableBalance: number;
  ledgerRows?: WorkerLedgerEntryRow[];
  organizationName?: string;
  mode?: PdfOutputMode;
}

/**
 * Generates an Excel-sheet-style Worker Salary & Hajri Slip PDF strictly for the chosen period,
 * showing Site-wise Hajri distribution, Date-wise Site Attendance shifts, and Payment/Advance deductions.
 * Pure programmatic vector PDF — zero webpage UI elements.
 */
export function generateWorkerSalarySlipPdf(options: WorkerSalarySlipPdfOptions): void {
  const {
    worker,
    periodLabel,
    periodStartDate = null,
    dailyRate,
    attendanceRecords,
    payments,
    siteMap,
    siteBreakdown,
    totalHajri,
    grossEarnings,
    totalAdvancesPaid,
    totalWagesPaid,
    openingBalance = 0,
    closingBalance,
    netPayableBalance,
    ledgerRows = [],
    organizationName,
    mode = 'download',
  } = options;

  const finalClosingBalance =
    typeof closingBalance === 'number' ? closingBalance : netPayableBalance;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182mm
  const todayStr = getTodayDateString();
  const workerTitle = getWorkerDisplayName(worker);
  const totalPaidAll = totalAdvancesPaid + totalWagesPaid;

  // 1. Header Banner
  doc.setFillColor(26, 31, 54);
  doc.rect(margin, 12, contentWidth, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('WORKER SALARY & HAJRI SLIP', margin + 4, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    [organizationName || 'Workforce Khata Statement', `Period: ${periodLabel}`, `Date: ${todayStr}`].join('   |   '),
    margin + 4,
    24.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(workerTitle, pageWidth - margin - 4, 19, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Rate: ${formatInrPdf(dailyRate)} / day`, pageWidth - margin - 4, 24.5, { align: 'right' });

  const statusText =
    finalClosingBalance > 0
      ? 'Payable to Worker'
      : finalClosingBalance === 0
        ? 'Settled'
        : 'Advance Excess (Recoverable)';

  // 2. Worker Dossier & Settlement Summary Grid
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
      1: { cellWidth: 49, halign: 'left' },
      2: { cellWidth: 45, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
      3: { cellWidth: 46, halign: 'right', fontStyle: 'bold' },
    },
    body: [
      ['Worker Name / Code', workerTitle, 'Opening Balance (B/F)', formatInrPdf(openingBalance)],
      ['Phone / Role', `${worker.phone || 'N/A'} | ${worker.role || 'General Worker'}`, `(+) Period Earned (${totalHajri.toFixed(1)} Hajri)`, formatInrPdf(grossEarnings)],
      ['Daily Wage Rate', `${formatInrPdf(dailyRate)} / day`, '(-) Advances / Travelling Paid', `- ${formatInrPdf(totalAdvancesPaid)}`],
      ['Selected Period', periodLabel, '(-) Wages Settled Paid', `- ${formatInrPdf(totalWagesPaid)}`],
      ['Settlement Status', statusText, '(=) Closing Balance (C/F)', formatInrPdf(finalClosingBalance)],
    ],
    didParseCell: (data) => {
      if (data.row.index === 0 && data.column.index === 3) {
        data.cell.styles.textColor = openingBalance >= 0 ? [26, 31, 54] : [185, 28, 28];
      }
      if ((data.row.index === 2 || data.row.index === 3) && data.column.index === 3) {
        data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.row.index === 4 && data.column.index === 3) {
        data.cell.styles.textColor = finalClosingBalance >= 0 ? [0, 135, 90] : [185, 28, 28];
      }
    },
  });

  // 3. Site-Wise Hajri & Earnings Distribution
  let currentY = ((doc as any).lastAutoTable?.finalY || 78) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(26, 31, 54);
  doc.text(`SITE-WISE HAJRI BREAKDOWN (${siteBreakdown.length} SITE${siteBreakdown.length === 1 ? '' : 'S'})`, margin, currentY);

  const siteRows =
    siteBreakdown.length > 0
      ? siteBreakdown.map((s, idx) => [
          String(idx + 1),
          s.siteName,
          String(s.shiftsCount ?? attendanceRecords.filter((r) => (r.siteId || 'unassigned') === s.siteId).length),
          `${s.hajriCount.toFixed(1)} Hajri`,
          `${s.pct}%`,
          formatInrPdf(s.siteEarnings),
        ])
      : [['-', 'No site attendance logged in selected period', '0', '0.0 Hajri', '0%', formatInrPdf(0)]];

  autoTable(doc, {
    startY: currentY + 2.5,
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
      fontSize: 8,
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
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 74 },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 26, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
    head: [['#', 'Construction Site', 'Shifts', 'Total Hajri', 'Share', 'Wages Earned']],
    body: siteRows,
    foot: [[
      '',
      'TOTAL ACROSS SITES',
      String(attendanceRecords.length),
      `${totalHajri.toFixed(1)} Hajri`,
      siteBreakdown.length > 0 ? '100%' : '0%',
      formatInrPdf(grossEarnings),
    ]],
    didParseCell: (data) => {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 3) {
        data.cell.styles.halign = 'right';
      }
      if ((data.section === 'head' || data.section === 'foot') && data.column.index === 2) {
        data.cell.styles.halign = 'center';
      }
    },
  });

  // 4. Date-Wise Site Attendance & Hajri Schedule
  currentY = ((doc as any).lastAutoTable?.finalY || 120) + 7;
  if (currentY > 250) {
    doc.addPage();
    currentY = 16;
  }

  const sortedAtt = attendanceRecords.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(26, 31, 54);
  doc.text(`DATE-WISE ATTENDANCE & SITE HAJRI LOG (${sortedAtt.length} SHIFTS)`, margin, currentY);

  const attRows =
    sortedAtt.length > 0
      ? sortedAtt.map((r, idx) => {
          const hVal = typeof r.hajri === 'number' ? r.hajri : 0;
          const wage = getAttendanceRecordWage(r, dailyRate);
          const baseSiteName = siteMap.get(r.siteId) || (r.siteId ? `Site #${r.siteId.slice(0, 6)}` : 'Unassigned Site');
          const sName = r.isLedgerOverwritten
            ? `${baseSiteName} [OVERWRITTEN${r.ledgerOverrideRemark ? `: ${r.ledgerOverrideRemark}` : ''}]`
            : baseSiteName;
          return [
            String(idx + 1),
            r.date || '-',
            sName,
            formatTime(r.checkInTime, '09:00 AM'),
            formatTime(r.checkOutTime, '-'),
            r.workedHours || '-',
            hVal.toFixed(1),
            formatInrPdf(wage),
          ];
        })
      : [['-', '-', 'No attendance shifts found in selected period', '-', '-', '-', '0.0', formatInrPdf(0)]];

  autoTable(doc, {
    startY: currentY + 2.5,
    margin: { left: margin, right: margin, bottom: 16 },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.7,
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: 1.9,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 50 },
      3: { cellWidth: 20 },
      4: { cellWidth: 20 },
      5: { cellWidth: 20 },
      6: { cellWidth: 16, halign: 'right' },
      7: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
    head: [['#', 'Date', 'Site Name', 'In', 'Out', 'Hours', 'Hajri', 'Wage Earned']],
    body: attRows,
    foot: [[
      '',
      '',
      'TOTAL ATTENDANCE EARNED',
      '',
      '',
      `${sortedAtt.length} shifts`,
      totalHajri.toFixed(1),
      formatInrPdf(grossEarnings),
    ]],
    didParseCell: (data) => {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 6) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  // 5. Payments, Advances & Travelling Ledger
  currentY = ((doc as any).lastAutoTable?.finalY || 170) + 7;
  if (currentY > 250) {
    doc.addPage();
    currentY = 16;
  }

  const sortedPays = payments.slice().sort((a, b) => (a.paymentDate || '').localeCompare(b.paymentDate || ''));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(26, 31, 54);
  doc.text(`PAYMENTS, ADVANCES & TRAVELLING LOG (${sortedPays.length} ENTRIES)`, margin, currentY);

  const payRows =
    sortedPays.length > 0
      ? sortedPays.map((p, idx) => [
          String(idx + 1),
          p.paymentDate || '-',
          formatPaymentCategoryPdf(p),
          formatPaymentMethodLabel(p.paymentMethod),
          p.paidTo || worker.name || '-',
          p.notes || p.recordedBy || '-',
          formatInrPdf(p.amount),
        ])
      : [['-', '-', '-', '-', 'No payments or advances recorded in selected period', '-', formatInrPdf(0)]];

  autoTable(doc, {
    startY: currentY + 2.5,
    margin: { left: margin, right: margin, bottom: 20 },
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.7,
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: 1.9,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 28 },
      3: { cellWidth: 22 },
      4: { cellWidth: 34 },
      5: { cellWidth: 42 },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
    head: [['#', 'Date', 'Category', 'Method', 'Paid To / Account', 'Remarks / Ref', 'Amount']],
    body: payRows,
    foot: [[
      '',
      '',
      '',
      '',
      'TOTAL DISBURSED',
      `Closing Bal: ${formatInrPdf(finalClosingBalance)}`,
      formatInrPdf(totalPaidAll),
    ]],
    didParseCell: (data) => {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index === 6) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.column.index === 6 && sortedPays.length > 0) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  // 5B. Chronological Running Ledger Statement (Opening -> Credits/Debits -> Closing Carry-Forward)
  if (ledgerRows.length > 0 || openingBalance !== 0 || periodStartDate) {
    currentY = ((doc as any).lastAutoTable?.finalY || 200) + 7;
    if (currentY > 245) {
      doc.addPage();
      currentY = 16;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(26, 31, 54);
    doc.text('ACCOUNT LEDGER STATEMENT (OPENING TO CLOSING BALANCE)', margin, currentY);

    const statementBody: string[][] = [
      [
        '-',
        periodStartDate || '-',
        periodStartDate ? `Opening Balance B/F (Before ${periodStartDate})` : 'Opening Balance B/F',
        'Carry Fwd',
        openingBalance > 0 ? formatInrPdf(openingBalance) : '-',
        openingBalance < 0 ? formatInrPdf(Math.abs(openingBalance)) : '-',
        formatInrPdf(openingBalance),
      ],
      ...ledgerRows.map((row, idx) => [
        String(idx + 1),
        row.date || '-',
        row.isOverwritten
          ? `[OVERWRITTEN] ${row.particulars}${row.overrideRemark ? ` | Remark: ${row.overrideRemark}` : ''}`
          : row.particulars,
        row.siteOrMethod,
        row.credit > 0 ? formatInrPdf(row.credit) : '-',
        row.debit > 0 ? formatInrPdf(row.debit) : '-',
        formatInrPdf(row.runningBalance),
      ]),
    ];

    autoTable(doc, {
      startY: currentY + 2.5,
      margin: { left: margin, right: margin, bottom: 20 },
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.7,
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 1.9,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [30, 41, 59],
        overflow: 'linebreak',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 20 },
        2: { cellWidth: 53 },
        3: { cellWidth: 28 },
        4: { cellWidth: 24, halign: 'right' },
        5: { cellWidth: 24, halign: 'right' },
        6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      },
      head: [['#', 'Date', 'Particulars', 'Site / Mode', 'Amount (+)', 'Paid (-)', 'Balance']],
      body: statementBody,
      foot: [[
        '',
        '',
        'CLOSING BALANCE (CARRIED FORWARD)',
        '',
        formatInrPdf(grossEarnings),
        formatInrPdf(totalPaidAll),
        formatInrPdf(finalClosingBalance),
      ]],
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 4) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && data.column.index === 4 && data.cell.raw !== '-') {
          data.cell.styles.textColor = [0, 135, 90];
        }
        if (data.section === 'body' && data.column.index === 5 && data.cell.raw !== '-') {
          data.cell.styles.textColor = [185, 28, 28];
        }
        if (data.section === 'body' && data.column.index === 6) {
          const val = data.row.index === 0 ? openingBalance : (ledgerRows[data.row.index - 1]?.runningBalance ?? 0);
          data.cell.styles.textColor = val >= 0 ? [0, 135, 90] : [185, 28, 28];
        }
      },
    });
  }

  // 6. Signature Block
  let sigY = ((doc as any).lastAutoTable?.finalY || 220) + 14;
  if (sigY > 272) {
    doc.addPage();
    sigY = 26;
  }
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY, margin + 55, sigY);
  doc.line(pageWidth - margin - 55, sigY, pageWidth - margin, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Worker Signature (${worker.name})`, margin, sigY + 4.5);
  doc.text('Authorized Contractor Signatory', pageWidth - margin, sigY + 4.5, { align: 'right' });

  const safeName = sanitizeFilenamePart(worker.name);
  const safePeriod = sanitizeFilenamePart(periodLabel);
  const filename = `${safeName}_Salary_Slip_${safePeriod}_${todayStr}.pdf`;

  finalizePdfOutput(doc, filename, `${worker.name} - Salary & Hajri Slip (${periodLabel})`, mode);
}

export interface KhataReportPdfOptions {
  reportType: 'attendance' | 'worker_payments' | 'consolidated' | 'vendors' | 'ledger';
  periodLabel?: string;
  searchQuery?: string;
  attendanceSummaries?: WorkerKhataSummary[];
  consolidatedSummaries?: WorkerKhataSummary[];
  workerPayments?: PaymentLedgerEntry[];
  vendorSummaries?: Array<{
    vendorName: string;
    category: string;
    billsCount: number;
    latestDate: string;
    totalPaid: number;
    payments: PaymentLedgerEntry[];
  }>;
  ledgerPayments?: PaymentLedgerEntry[];
  totals?: {
    workerAdvancesPaid: number;
    vendorMaterialPaid: number;
    totalHajriWages: number;
    totalHajriDays: number;
    netLabourBalance: number;
  };
  mode?: PdfOutputMode;
}

/**
 * Generates an Excel-sheet-style PDF report for any Khata / Payments ledger tab.
 * Pure vector PDF without browser UI chrome or controls.
 */
export function generateKhataLedgerPdf(options: KhataReportPdfOptions): void {
  const {
    reportType,
    periodLabel = 'All Time',
    searchQuery = '',
    attendanceSummaries = [],
    consolidatedSummaries = [],
    workerPayments = [],
    vendorSummaries = [],
    ledgerPayments = [],
    totals,
    mode = 'download',
  } = options;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const todayStr = getTodayDateString();

  const titleMap: Record<KhataReportPdfOptions['reportType'], string> = {
    attendance: 'REGISTERED WORKERS HAJRI & PAYOUT SHEET',
    consolidated: 'CONSOLIDATED HAJRI & PAYROLL STATEMENT',
    worker_payments: 'WORKERS PAYMENT & ADVANCE LEDGER',
    vendors: 'VENDOR & MATERIAL KHATA SUMMARY',
    ledger: 'COMPLETE KHATA & FINANCIAL HISTORY',
  };
  const reportTitle = titleMap[reportType];

  // Header Banner
  doc.setFillColor(26, 31, 54);
  doc.rect(margin, 12, contentWidth, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text(reportTitle, margin + 4, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(203, 213, 225);
  const subParts = [
    `Period: ${periodLabel}`,
    searchQuery.trim() ? `Filter: "${searchQuery.trim()}"` : '',
    `Generated: ${todayStr}`,
  ].filter(Boolean);
  doc.text(subParts.join('   |   '), margin + 4, 24.5);

  if (totals) {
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
        0: { cellWidth: 44, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
        1: { cellWidth: 47, halign: 'right', fontStyle: 'bold' },
        2: { cellWidth: 44, fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [71, 85, 105] },
        3: { cellWidth: 47, halign: 'right', fontStyle: 'bold' },
      },
      body: [
        [
          'Worker Advances Paid',
          formatInrPdf(totals.workerAdvancesPaid),
          'Vendor & Material Paid',
          formatInrPdf(totals.vendorMaterialPaid),
        ],
        [
          `Total Hajri Wages (${totals.totalHajriDays.toFixed(1)}d)`,
          formatInrPdf(totals.totalHajriWages),
          'Net Labour Balance',
          formatInrPdf(totals.netLabourBalance),
        ],
      ],
    });
  }

  const startY = ((doc as any).lastAutoTable?.finalY || 28) + 6;

  if (reportType === 'attendance' || reportType === 'consolidated') {
    const list = reportType === 'attendance' ? attendanceSummaries : consolidatedSummaries;
    const sumHajri = list.reduce((s, r) => s + r.totalHajriEarned, 0);
    const sumGross = list.reduce((s, r) => s + r.totalEarnedAmount, 0);
    const sumPaid = list.reduce((s, r) => s + r.totalAdvancesPaid + r.totalWagesPaid, 0);
    const sumNet = list.reduce((s, r) => s + r.netPayableBalance, 0);

    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin, bottom: 16 },
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.7,
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 1.9,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [30, 41, 59],
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 42 },
        2: { cellWidth: 27 },
        3: { cellWidth: 16, halign: 'right' },
        4: { cellWidth: 20, halign: 'right' },
        5: { cellWidth: 22, halign: 'right' },
        6: { cellWidth: 22, halign: 'right' },
        7: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      },
      head: [['#', 'Worker Name', 'Code / Phone', 'Hajri', 'Rate/Day', 'Gross Wages', 'Paid/Adv.', 'Net Balance']],
      body:
        list.length > 0
          ? list.map((s, idx) => [
              String(idx + 1),
              s.workerName,
              s.workerCode || s.phone || '-',
              s.totalHajriEarned.toFixed(1),
              formatInrPdf(s.dailyRate),
              formatInrPdf(s.totalEarnedAmount),
              formatInrPdf(s.totalAdvancesPaid + s.totalWagesPaid),
              formatInrPdf(s.netPayableBalance),
            ])
          : [['-', 'No worker records found', '-', '0.0', '-', '-', '-', '-']],
      foot: [[
        '',
        `TOTAL (${list.length} WORKERS)`,
        '',
        sumHajri.toFixed(1),
        '',
        formatInrPdf(sumGross),
        formatInrPdf(sumPaid),
        formatInrPdf(sumNet),
      ]],
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 3) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && data.column.index === 7 && list.length > 0) {
          const item = list[data.row.index];
          if (item) {
            data.cell.styles.textColor = item.netPayableBalance >= 0 ? [0, 135, 90] : [185, 28, 28];
          }
        }
      },
    });
  } else if (reportType === 'vendors') {
    const sumPaid = vendorSummaries.reduce((s, v) => s + v.totalPaid, 0);
    const sumBills = vendorSummaries.reduce((s, v) => s + v.billsCount, 0);

    autoTable(doc, {
      startY,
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
        fontSize: 8,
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
        overflow: 'linebreak',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 58 },
        2: { cellWidth: 28 },
        3: { cellWidth: 18, halign: 'center' },
        4: { cellWidth: 24 },
        5: { cellWidth: 44, halign: 'right', fontStyle: 'bold' },
      },
      head: [['#', 'Vendor / Supplier / Contractor', 'Category', 'Bills', 'Latest Date', 'Total Paid']],
      body:
        vendorSummaries.length > 0
          ? vendorSummaries.map((v, idx) => [
              String(idx + 1),
              v.vendorName,
              (v.category || 'Vendor').toUpperCase(),
              String(v.billsCount),
              v.latestDate || '-',
              formatInrPdf(v.totalPaid),
            ])
          : [['-', 'No vendor entries found', '-', '0', '-', formatInrPdf(0)]],
      foot: [[
        '',
        `TOTAL (${vendorSummaries.length} VENDORS)`,
        '',
        `${sumBills} Bills`,
        '',
        formatInrPdf(sumPaid),
      ]],
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index === 5) {
          data.cell.styles.halign = 'right';
        }
        if ((data.section === 'head' || data.section === 'foot') && data.column.index === 3) {
          data.cell.styles.halign = 'center';
        }
      },
    });
  } else {
    const list = reportType === 'worker_payments' ? workerPayments : ledgerPayments;
    const sumCredits = list.filter((p) => isClientMilestoneReceipt(p)).reduce((s, p) => s + p.amount, 0);
    const sumDebits = list.filter((p) => !isClientMilestoneReceipt(p)).reduce((s, p) => s + p.amount, 0);

    autoTable(doc, {
      startY,
      margin: { left: margin, right: margin, bottom: 16 },
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.7,
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.6,
        cellPadding: 1.9,
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        textColor: [30, 41, 59],
        overflow: 'linebreak',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 21 },
        2: { cellWidth: 42 },
        3: { cellWidth: 28 },
        4: { cellWidth: 24 },
        5: { cellWidth: 32 },
        6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      },
      head: [['#', 'Date', 'Payee / Worker', 'Category', 'Method', 'Notes / Site', 'Amount']],
      body:
        list.length > 0
          ? list.map((p, idx) => {
              const isCr = isClientMilestoneReceipt(p);
              const payee =
                reportType === 'worker_payments'
                  ? p.workerName || p.paidTo || 'Worker'
                  : p.paidTo || p.workerName || 'Payee';
              const detail = [p.siteName ? `[${p.siteName}]` : '', p.notes || ''].filter(Boolean).join(' ') || '-';
              return [
                String(idx + 1),
                p.paymentDate || '-',
                payee,
                formatPaymentCategoryPdf(p),
                (p.paymentMethod || 'gpay').replace(/_/g, ' ').toUpperCase(),
                detail,
                `${isCr ? '+' : ''}${formatInrPdf(p.amount)}`,
              ];
            })
          : [['-', '-', 'No payment entries match the current filter', '-', '-', '-', formatInrPdf(0)]],
      foot: [[
        '',
        '',
        `TOTAL (${list.length} ENTRIES)`,
        '',
        '',
        reportType === 'ledger' && sumCredits > 0 ? `Cr: ${formatInrPdf(sumCredits)}` : '',
        formatInrPdf(reportType === 'ledger' && sumCredits > 0 ? sumDebits : list.reduce((s, p) => s + p.amount, 0)),
      ]],
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index === 6) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && data.column.index === 6 && list.length > 0) {
          const item = list[data.row.index];
          if (item && isClientMilestoneReceipt(item)) {
            data.cell.styles.textColor = [0, 135, 90];
          }
        }
      },
    });
  }

  const safeType = sanitizeFilenamePart(reportType);
  const filename = `Khata_${safeType}_${todayStr}.pdf`;
  finalizePdfOutput(doc, filename, reportTitle, mode);
}
