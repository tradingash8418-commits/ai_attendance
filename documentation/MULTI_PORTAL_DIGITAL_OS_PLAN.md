# Averox Digital Operations & Multi-Portal Construction OS — Master Architecture Plan (v2.0 — Industry SOP Benchmarked)

> **Document Purpose:** Comprehensive, end-to-end architectural and product plan to digitize all company operations across **Founder (God View)**, **Operations Manager**, **Accountant**, **Site Supervisors**, **Clients (Business Owners)**, **Vendors**, and **Workers (WhatsApp)** — regulated by a **single centralized Firebase + Cloud Functions + Cloud Storage server**.
> **Benchmarked Against:** Real-world Commercial Interior & Turnkey Construction ERP SOPs (`Complete_VizDom_Documentation.md` — Sales, Design, Projects Execution, Purchase P2P, Vendors, Finance MIS & Payables, Tasks, and AI Copilot), streamlined to preserve extreme simplicity for Indian site teams and clients.
> **Status:** Planning Only (Zero production code modified)

---

## 1. Executive Vision: Benchmark Lessons vs. Our Advantage

### What VizDom SOPs Teach Us About Turnkey Contracting
Reviewing a production interior/turnkey construction ERP (`VizDom`) highlights exact operational controls that prevent cash leaks, margin erosion, and client/vendor disputes:
1. **Separate GRN vs. SRN at Site:** Material deliveries require a **GRN (Goods Receipt Note + Challan)** while contractor/labour measurement billing (ceiling, polish, flooring SFT/RFT) requires an **SRN (Service Receipt Note + Measurement Sheet)**.
2. **Automated 2-Check Invoice Gate (`PASS` / `FAIL`):** Vendor invoices cannot be approved if `Total Invoiced > PO Value` or `Total Invoiced > Approved GRN/SRN Value` (allowing only `₹10` / `0.01%` rounding tolerance).
3. **`Limit Available for Payments` Margin Guard:** Prevent paying vendors more than `(Client Receipts × [Target Cost / Contract Base]) − Already Paid` — safeguarding the contractor's Ex-GST profit margin at every stage of the project.
4. **Split Payment Controls (GST Hold, Retention %, TDS & PO Advance Caps):** Ability to pay `Base Only` when a vendor hasn't filed GST, automatically hold `Retention %` (e.g., 5%–10% locked per invoice for 6-month snag/DLP), adjust Advances, and deduct TDS.
5. **Budget & Contract Versioning (`Original` vs. `Revised`):** Locking initial approved Contract & Target Cost (`Original BCS`), requiring re-approval + field-level diff (`View Changes`) for scope/rate changes (`Revised`), and separating `Est. Final Margin` vs. `Cashflow Net Position`.
6. **Client-Visibility Gate (`clientVisible: boolean`) + Weekly Client Progress Reports (WPR):** Raw site photos and internal rates stay hidden until curated; weekly visual progress + render/scope comparisons can be exported cleanly for clients who rarely log in.
7. **Approval Ageing Tracking:** Knowing not only *what* is pending, but *whose desk* it is stuck on and for *how many days*.

### Where Our System Will Be Better & Simpler Than Legacy ERPs
VizDom's SOPs also expose real pain points we explicitly solve from Day 1:
- **No manual 2–3 hr Google Form delays:** Vendors & Supervisors submit directly into Firestore with **instant AI OCR pre-fill + scan validation** (no manual MIS spreadsheet re-entry).
- **No duplicate manpower entry:** Your existing **WhatsApp AI Face Recognition Attendance** automatically feeds daily **Manpower Reports (MPR)** and **Labour Costs**.
- **No "Send Back = Reject to Start":** Approvers can click **`Request Correction`** on a bill/PO/GRN, keeping prior comments & scan attached instead of forcing re-upload from scratch.
- **Native RazorpayX + Bank UTR Sync:** Eliminates manual bank file reconciliation wherever payouts run through RazorpayX (plus clean CSV/UTR closeout for NEFT/RTGS).
- **Real-time GST & Ex-GST Margin Math Built-In:** Already aligned with your Base + 18% GST + Ex-GST Profit Margin model.

---

## 2. System Topology: Single Central Server, Role-Tailored Simple Portals

All portals connect to **one central regulated backend** (`Firebase Auth`, `Cloud Firestore`, `Cloud Functions v2`, `Supabase/Firebase Storage`, `Meta WhatsApp Cloud API`, `RazorpayX`), while each role gets a **minimal, focused workspace**:

```mermaid
flowchart TB
    subgraph Central["Central Regulated Backend (Single Source of Truth)"]
        AUTH["Firebase Auth + Custom Claims\n(admin, ops_manager, accountant, supervisor, client, vendor)"]
        FS["Cloud Firestore (organizations/orgId/...)\nSites, Budgets, POs, GRNs/SRNs, Bills, Quotes, Ledgers, AuditLogs"]
        CF["Cloud Functions v2 (asia-south1)\nRBAC, 2-Check Invoice Gate, Limit Guard, Triggers, Auto-Sync"]
        ST["Cloud Storage (Supabase / Firebase)\nBill Scans, Quotations, Challans, Measurement Sheets, Site Photos, PDFs"]
        WA["Meta WhatsApp Cloud API\nAttendance AI, Alerts, Task Updates, Broadcasts"]
        RZP["RazorpayX + Bank Payout Engine"]
    end

    ADMIN["1. Founder God View (/admin)\nFull Control, Approvals, Margins, Audit Timeline"] <--> AUTH
    OPS["2. Operations & Purchase (/ops)\nWPR/DPR, Indents, POs, GRN/SRN L1, Quotes, Snags"] <--> AUTH
    FIN["3. Accountant Desk (/finance)\nScan-vs-OCR Audit, Invoice Pass/Fail, Tax/TDS, Payouts, Client RA Bills"] <--> AUTH
    SUP["4. Supervisor Mobile App (/supervisor)\nChallan/GRN/SRN Scans, Task %, Site Photos, Indents"] <--> AUTH
    CLIENT["5. Client Portal (/client)\nProgress Photos, Quote Approvals, RA Ledger, PDFs, Snags"] <--> AUTH
    VENDOR["6. Vendor Link (/vendor)\nKYC Onboarding, Quote Upload, Tax Invoice Upload, UTR Track"] <--> AUTH
    WORKERS["7. Workers (Existing WhatsApp)\nSelfie Check-in, Tasks, Khata Updates"] <--> WA

    AUTH --> CF
    CF --> FS
    CF --> ST
    CF --> WA
    CF --> RZP
```

---

## 3. Comprehensive Role Matrix (Permissions, Actions & Hard Walls)

| Module / Capability | Founder (Admin God View) | Operations Manager (PM / Purchase) | Accountant (Finance / Payables) | Site Supervisor (Mobile Field) | Client (Business Owner) | Vendor / Subcontractor | Workers (WhatsApp) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Company P&L, Ex-GST Profit Margin %, Cash Runway** | **Full Access** | Hidden | View Only *(for Limit check)* | **Strictly Hidden** | **Strictly Hidden** | **Strictly Hidden** | Hidden |
| **Site Budgets (Original vs Revised Cost & Diff)** | Approve + Lock Versions | Draft / Propose Revision | View Verified Baseline | Hidden | **Strictly Hidden** | Hidden | Hidden |
| **`Limit Available for Payments` Guard** | Override Allowed | View Remaining Limit | Enforced at Payables | Hidden | Hidden | Hidden | Hidden |
| **Client Contract, RA Milestones & Tax (Base + GST)** | Full Access | View Delivery Milestones | Record Client Inflows & TDS | Hidden | **Own Site Only** | Hidden | Hidden |
| **Client Quotations & Change Orders (Extra Work)** | Final Approve before Client | Upload Scan + Draft BOQ | Verify GST & Totals | View Scope Only | **View, Comment & Approve/Reject** | N/A | Hidden |
| **Vendor Onboarding (KYC, GST, Bank, Cancelled Cheque)** | Final Approve | Invite / Fill KYC Draft | Verify Bank/GST + Issue Code | Hidden | Hidden | **Submit / View Own KYC** | Hidden |
| **Material Indents & Vendor Quotes Comparison** | Approve Above Slab | Raise PO from Budget / Quote / Text | Verify Tax Terms | **Raise Site Indent** | Hidden | **Submit Quote** | Hidden |
| **Purchase / Work Orders (`PO` / `WO` + Amendments)** | Final Sign-Off | Create, Amend & Dispatch PO | View Linked PO | View Items Qty Only *(Optional: hide rates)* | Hidden | **Accept PO (`<=10d`)** | Hidden |
| **GRN (Material) & SRN (Measured Work %) + Scans** | Override / Audit | Approve GRN/SRN + Reset Pending | Read Approved Totals | **Create on Mobile + Attach Challan/Meas. Sheet** | Hidden *(Cost-Plus opt-in)* | View Accepted Qty | Hidden |
| **Vendor Invoices (`PASS`/`FAIL` 2-Check + Scan OCR)** | Final Payout Sign-Off | Level 1 Verify + Clear FAIL | Level 2 Audit (GST/TDS/OCR) | Hidden | Hidden | **Upload Invoice + Credit Note** | Hidden |
| **Split Payouts (Full, Base-Only, Retention, Advance)** | Authorize & Execute Bank/RZP | Raise Payment Request | Process Payout & Attach UTR | Petty Cash Bills Only | Hidden | **Track Status & UTR** | Receive Wages |
| **DPR (Task %), MPR (Auto Attendance) & Site Photos** | Full View + Lock | Weekly Plan Setup + Curate Photos | Read Verified Hajri | **Daily Task % + Area Photos** | **View Approved Photos + Weekly WPR** | Hidden | WhatsApp Selfie Check-in |
| **Snags, Document Locker & Post-Handover Archive** | Full Access | Assign & Close Snags + Mark Docs External | Upload Invoices/Receipts | Upload "After Fix" Photo | **Raise Snags + Download Warranties/Drawings** | Hidden | Hidden |
| **Immutable God View Audit Log & Approval Ageing** | **Full Access (Uneditable)** | Own Site Logs Only | Financial Audit Logs | Hidden | Hidden | Hidden | Hidden |

---

## 4. Deep-Dive Workflows (Digitizing Every Moving Part)

### Workflow 1: Site Budget Versioning & Profit Protection (`Limit Available for Payments`)
1. **Contract Setup:** Founder sets **Contract Base (Excl. GST)**, **GST % (default 18%)**, **Target Profit Margin (% or ₹ on Base Excl. GST)**, and **Target Expense Budget (Original BCS)**.
2. **Change Management:** Any extra scope (`Revised Contract`) or cost revision (`Revised Target Budget`) creates **Version 2, Version 3** with a side-by-side **`View Changes`** diff — requiring Founder approval before taking effect.
3. **Automatic Margin Guardrail (Adopted from VizDom Finance SOP-03):**
   Whenever Ops or Purchase tries to raise a vendor payment on a site:
   $$\text{Safe Spend Limit} = \left(\text{Client Receipts (Base)} \times \frac{\text{Target Expense Budget}}{\text{Contract Base Value}}\right) - \text{Total Site Expenses Paid}$$
   - If a payment exceeds `Safe Spend Limit`, the UI warns **`Limit Exceeded — Protecting Target Margin`** and blocks non-Admin approval unless the Founder explicitly enters a **Limit Override**.

### Workflow 2: Material & Contractor Execution (`Indent → PO → GRN/SRN → Invoice PASS/FAIL → Payout`)

```mermaid
flowchart LR
    IND["1. Site Indent\nSupervisor requests material/urgency"] --> QUOTE["2. Vendor Quotes\nOps uploads 2-3 PDF/WhatsApp quotes"]
    QUOTE --> PO["3. Purchase / Work Order\nApproved by slab -> Vendor Accepts"]
    PO --> REC["4. Site Receipt (Mobile)\nMaterial -> GRN + Challan\nContractor Work -> SRN (% + Meas. Sheet)"]
    REC --> INV["5. Vendor / Ops Invoice Upload\nScan + Entered Base/GST/TDS"]
    INV --> GATE{"6. Automated 2-Check Gate\nCheck 1: Sum Inv <= PO\nCheck 2: Sum Inv <= Approved GRN/SRN"}
    GATE -- "Diff > Rs.10 or >0.01%" --> FAIL["FAIL: Blocked\nFix PO, Approve GRN, or Add Credit Note"]
    GATE -- "Within Tolerance" --> PASS["PASS -> Accounts & OCR Audit\nBase vs GST vs TDS Split + Retention %"]
    PASS --> PAY["7. Payment Request & Payout\nFounder Sign-Off -> RazorpayX / UTR\nAuto-writes PaymentLedger & MaterialInward"]
```

**Key Safeguards Built Into This Flow:**
- **No Attachment = Cannot Submit:** A GRN cannot be submitted without a **Delivery Challan / Photo**; an SRN cannot be submitted without a **Measurement Sheet / Progress Photo**; a Vendor Bill cannot be submitted without a **Tax Invoice / Bill Scan**.
- **Invoice Type Splits (Accountant Control):**
  - `Invoice Full (Base + GST)`
  - `Invoice Base Only` *(holds GST automatically until vendor files GST return)*
  - `Retention Release` *(tracks 5%–15% snag/DLP retention locked on the first payment of that invoice)*
  - `Tax / GST Release` *(pays previously withheld GST later)*
  - `PO Advance` *(capped e.g. at 80% of PO value unless Founder overrides, and auto-adjusted when final invoice arrives)*
- **`Send Back for Correction`:** Instead of discarding rejected bills, Ops/Accounts can flag a specific error (`Wrong GSTIN`, `Missing Challan`, `OCR Total Mismatch`), returning it to the exact step with history preserved.

### Workflow 3: Client Quotation, Progress & Billing Loop (`/client`)
1. **Curated Visual Transparency (`Area / Stage Pins` + `clientVisible` Gate):**
   - Each site defines simple tracking areas (`Reception`, `Workstations`, `Ceiling & HVAC`, `Washrooms`, `Facade` — no complex 3D CAD required unless uploaded).
   - Supervisors capture photos tagged to an area (`Daily Progress Photos` vs `Loose Photos`).
   - Operations toggles **`Show to Client`** on clean, verified photos — Clients see a neat timeline (and side-by-side **Design/Render vs Site Actual** comparison if a reference render was uploaded!).
2. **Weekly Progress Report (WPR) + Daily Auto-Manpower:**
   - Monday: Ops sets the **Week's Plan & Client Milestones (`<= 100%` total check)**.
   - Daily (End of Day, 2 mins): Supervisor enters **Task `% Complete`** (anything `< 100%` auto-carries forward tomorrow; `100%` completes & archives cleanly) + unplanned work. **Manpower counts auto-populate from WhatsApp AI Attendance!**
   - Friday/Saturday: Ops clicks **Generate Weekly Client Report PDF**, reviews/unchecks any internal notes, and sends straight to Client + publishes to Client Portal Document Locker.
3. **Quotations & Extra Work (Change Orders) Approvals:**
   - Clients view Base Quotation + Extra Work Quotes (with scanned PDF + clear GST breakdown) and click **`Approve`** or **`Request Revision`** with comments — logged immutably so billing disputes drop to zero.
4. **Client Billing, RA Schedule & Statements:**
   - Clients see Contract Value (`Base + 18% GST`), RA Milestones (`RA-1`, `RA-2`... with % & status), Receipts Paid, Pending Balance, and **One-Click Download Excel-Style PDF Statement** + **Document Locker** (Drawings marked `Approved`, Certificates, Post-Handover Warranties — **rejected/superseded drawings automatically hidden!**).
5. **Snag / Issue Desk:**
   - Clients raise snags with photos (`Painting touch-up`, `Socket alignment`); Ops assigns to Supervisor; Supervisor uploads **"After Fix" Photo**; Client marks resolved.

### Workflow 4: Centralized Contextual Communication (No More Lost WhatsApp Threads)
Every object (`Quotation`, `Bill`, `PO`, `GRN/SRN`, `Indent`, `Task`, `Snag`) has an attached **`documentComments`** thread with:
- **`Internal Note` toggle** (`isInternalOnly: true` — visible to company staff only, **never visible to Client or Vendor**).
- **`@Mentions`** (`@Accountant`, `@Ops`, `@Supervisor`, `@Founder`) that send an instant WhatsApp alert with a deep link opening that exact record.

---

## 5. Centralized Firestore Collections (`organizations/{orgId}/...`)

All collections extend your existing Firebase schema seamlessly without breaking `sites`, `workers`, `attendanceRecords`, `paymentLedger`, `siteMaterialInward`, `tasks`, or `broadcasts`:

| Collection | Purpose | Key Schema Additions |
| :--- | :--- | :--- |
| **`users/{uid}`** *(root)* | Multi-portal auth + RBAC claims | `roles[]` (`admin \| ops_manager \| accountant \| supervisor \| client \| vendor`), `assignedSiteIds[]`, `clientSiteIds[]`, `vendorId`, `active` |
| **`siteSummaries/{siteId}`** | **Scale Engine:** Pre-aggregated KPIs maintained by Cloud Functions | `contractBase`, `gstAmount`, `targetBudget`, `totalCollected`, `totalSpent`, `safeSpendLimit`, `openBillsCount`, `pendingPoCommitments` |
| **`vendors/{vendorId}`** *(upgraded)* | Formal KYC + Auto Vendor Code | `vendorCode` (`VND-001`), `tradeName`, `legalGstName`, `gstApplicable`, `gstin`, `pan`, `turnoverLacs`, `bankDetails`, `cancelledChequeUrl`, `kycStatus` |
| **`quotations/{quoteId}`** | Client BOQ, Change Orders & Vendor Quotes | `quoteType` (`client_boq \| change_order \| vendor_quote`), `siteId`, `version`, `scanUrl`, `lineItems[]`, `baseAmount`, `gstRate`, `gstAmount`, `totalAmount`, `status`, `clientVisible`, `approvedByClientAt` |
| **`purchaseOrders/{poId}`** | Site POs / Work Orders + Versions | `poNumber`, `version`, `siteId`, `vendorId`, `orderType` (`purchase \| work`), `lineItems[]`, `paymentTerms`, `retentionPct`, `baseTotal`, `gstTotal`, `grandTotal`, `status`, `vendorAcceptedAt` |
| **`goodsReceipts/{grnId}`** | Mobile GRNs (Material) & SRNs (Work %) | `receiptType` (`GRN \| SRN`), `poId`, `siteId`, `condition`, `itemsReceived[]`, `completionPct`, `challanUrl`, `measurementSheetUrl`, `photos[]`, `status`, `approvedBy` |
| **`billSubmissions/{billId}`** | Invoices, OCR Check & Payment Requests | `siteId`, `poId`, `grnIds[]`, `vendorId`, `invoiceNo`, `scanUrl`, `ocrExtracted`, `entered` (`base, gst, tds, retention, net`), `checkPoPass`, `checkGrnPass`, `hasOcrVariance`, `paymentSplitType` (`full \| base_only \| retention \| tax \| advance`), `status`, `stageEnteredAt` *(for ageing)*, `utr` |
| **`materialIndents/{indentId}`** | Supervisor site material requests | `siteId`, `areaTag`, `items[]`, `urgency`, `photoUrl`, `requestedBy`, `status` |
| **`sitePlansAndPhotos/{itemId}`** | Areas, Weekly Plans (WPR), DPR % & Curated Photos | `siteId`, `type` (`area \| wpr_week \| progress_photo`), `areaTag`, `photos[]`, `renderUrl`, `clientVisible`, `taskUpdates[]` |
| **`projectDocuments/{docId}`** | Document Locker (Drawings, Contracts, Warranties) | `siteId`, `category` (`drawing \| contract \| warranty \| certificate`), `version`, `effectiveDate`, `fileUrl`, `status` (`approved \| superseded`), `clientVisible` |
| **`clientSnags/{snagId}`** | Client queries, Sample Approvals & Snags | `siteId`, `areaTag`, `type` (`snag \| sample_approval \| query`), `beforePhotoUrl`, `afterPhotoUrl`, `status`, `assignedTo` |
| **`documentComments/{commentId}`** | Contextual chat per Bill/Quote/PO/Snag | `entityType`, `entityId`, `siteId`, `authorUid`, `authorRole`, `message`, `isInternalOnly` |
| **`auditLogs/{logId}`** *(Cloud Functions write-only)* | Founder God View Immutable Audit History | `actorUid`, `actorRole`, `action`, `entityType`, `entityId`, `siteId`, `before`, `after`, `timestamp` |

---

## 6. Cloud Functions v2 & Zero-Regression Security Architecture

1. **Firebase Custom Claims & Multi-Portal Auth:**
   - Every user authenticates via Email/OTP or Google/Phone Auth; a Cloud Function sets Custom Claims `{ orgId, roles, assignedSiteIds, clientSiteIds, vendorId }`.
   - Next.js `middleware.ts` routes each role cleanly to `/admin`, `/ops`, `/finance`, `/supervisor`, `/client`, or `/vendor` (and optional custom subdomains later without backend changes).
2. **Replacing `allow read, write: if true` in `firestore.rules`:**
   - Server endpoints (`webhooks/whatsapp`, `face-service`, `razorpayx`) move to **`firebase-admin`** inside **Cloud Functions v2 (`asia-south1`)**.
   - Clients can **only** read `clientSafeProjects`, `clientVisible` photos/documents/quotations, and `clientStatements` — hard-blocked by Firestore Rules from `vendors`, `billSubmissions`, `workers`, `targetBudget`, and `targetProfitMargin`.
3. **Scaling Engine Built-In (Handling 50–100+ Sites Without Slowdown):**
   - Cloud Functions triggers maintain `siteSummaries/{siteId}` incrementally so dashboards load in `< 100ms` instead of scanning 50,000 raw docs.
   - All lists (`billSubmissions`, `auditLogs`, `paymentLedger`, `goodsReceipts`) use **cursor pagination (`limit(50)`)** and **Approval Ageing (`now - stageEnteredAt`)** indicators.
   - Heavy WhatsApp broadcasts & multi-user notifications run via **Cloud Tasks** queues instead of blocking HTTP loops.
4. **Founder AI Copilot (Inspired by VizDom `mAIa`):**
   - Lightweight query endpoint in Cloud Functions reading `siteSummaries`, `billSubmissions`, and `auditLogs` so Founder/Ops can ask instant questions (*"Rabale par Limit Available aur pending bills kitne hain?"*) or generate custom PDF/Excel reports.

---

## 7. Phased Implementation Roadmap (Zero Disruption to Current Operations)

| Phase | Core Deliverables | Zero-Regression Guarantee |
| :--- | :--- | :--- |
| **Phase 1: Foundation, RBAC, Scaling & God View Audit** | Firebase Auth Custom Claims (`admin`, `ops_manager`, `accountant`, `supervisor`, `client`, `vendor`), `firebase-admin` Cloud Functions v2 setup, `siteSummaries/{siteId}` aggregators, `auditLogs` triggers, Founder User/Access Manager, strict `firestore.rules`. | Existing Admin portal becomes `/admin` with **100% existing WhatsApp attendance & Khata intact**. |
| **Phase 2: Procurement, Bills & Financial Control Engine** | Vendor KYC + Auto Vendor Codes, PO/WO creation (with Budget/Quote/Text import & approval slabs), Mobile **GRN / SRN** with required challan/measurement scans, **2-Check Invoice Gate (`PASS`/`FAIL`)**, OCR Scan-vs-Entry Accountant Workbench, **`Limit Available for Payments` Guard**, Retention/GST-hold split payouts -> atomic sync to `paymentLedger` + `siteMaterialInward`. | Existing quick manual payments & WhatsApp OCR keep working side-by-side until team switches fully to `billSubmissions`. |
| **Phase 3: Role Portals (`/supervisor`, `/ops`, `/finance`, `/client`)** | Dedicated simple Mobile PWA for Supervisors (DPR % + GRN/SRN + Photos + Indents; auto-linked to WhatsApp Attendance MPR), Ops & Accountant Workbenches, White-Label **Client Project Portal** (Progress Gallery, Quote/Extra-Work Approvals, RA Ledger + Excel-style PDF Statement, Document Locker, Snags, Weekly WPR PDF). | Each user sees **only their clean portal** — zero overwhelm. |
| **Phase 4: Vendor Self-Service Portal, Budgets v2 & AI Copilot** | Tokenized OTP Vendor Portal (accept POs within 10 days, upload Tax Invoices passing live GRN checks, upload Credit Notes, track UTR), Budget Version Diffs (`Original` vs `Revised BCS`), Cloud Tasks broadcast queue, and Founder AI Insights Copilot. | Vendors & Workers self-serve with minimal office follow-up. |

---

## 8. Clarifying Decisions Before Phase 1 Execution
1. **Strictness of PO/GRN Gate:** For urgent petty/local site purchases (e.g. hardware `<= ₹5,000` paid via GPay/Cash), should Supervisors bypass formal POs via a streamlined **Direct Site Expense / Petty Bill (Scan + Amount)** while keeping strict `PO → GRN/SRN → Invoice PASS` for all Vendor/Contractor bills above `₹5,000`? *(Strongly recommended for Indian construction sites!)*
2. **Client Visibility Toggle (`Turnkey` vs `Cost-Plus`):** Defaulting clients to see Contract + Quotations + Milestones + Approved Photos + Snags + Document Locker, with a per-site option for Cost-Plus clients to also view verified material bills?
3. **Approval Thresholds & Limit Guard:** Should `Limit Available for Payments` act as a **soft warning** (Admin/Accountant can override with reason) or a **hard block** requiring Founder PIN/approval?
4. **URL Structure:** Unified domain (`/admin`, `/ops`, `/finance`, `/supervisor`, `/client`, `/vendor`) or custom subdomains (`client.yourcompany.com`, `portal.yourcompany.com`)?


---

## 9. Strict Project & Infrastructure Isolation ("Zero-Touch" Guarantee)

To guarantee **100% safety for your live attendance bot, Khata ledger, Site Budget & P&L, RazorpayX payouts, and existing calculations**, the new Multi-Portal OS will be built as a **completely separate frontend + separate Cloud Functions backend** inside the repository, sharing only the central **Firebase Project (`Auth`, `Firestore`) & Storage bucket**.

### Isolated Repository Folder Structure
```text
d:\face recognition attendence\
├── frontend/                     <-- [100% UNTOUCHED] Existing Admin Dashboard, WhatsApp Webhooks, OCR & RazorpayX
├── face-service/                 <-- [100% UNTOUCHED] Existing Python YuNet/SFace Face Recognition API
├── scripts/                      <-- [100% UNTOUCHED] Existing Migration & Backup Scripts
├── documentation/                <-- Planning, Architecture & Company SOPs
│
├── portals-app/                  <-- [NEW SEPARATE UI] Independent Next.js App (Ops, Accounts, Supervisor, Client, God View)
│   ├── app/
│   │   ├── admin/                (Founder God View: Audit Timeline, Exceptions, User Access, Approvals)
│   │   ├── ops/                  (Operations Manager: WPR, Quotes, POs, GRN Approvals, Photo Curation)
│   │   ├── finance/              (Accountant: Split-Screen Bill Audit, Invoice PASS/FAIL, Retention/GST Hold)
│   │   ├── supervisor/           (Mobile Field App: 4-Button GRN/SRN/Photos/Petty + Task % Slider)
│   │   ├── client/               (White-Label Client Portal: Quotes, Curated Photos, Statements, Snags)
│   │   └── vendor/               (Vendor Portal: KYC, PO Acceptance, Invoice Upload, Payment Status)
│   ├── lib/                      (Standalone Firebase Client Auth, PDF helpers — zero shared build coupling with frontend/)
│   └── package.json              (Separate dependencies, Vercel/Firebase Hosting target & env vars)
│
└── functions/                    <-- [NEW SEPARATE BACKEND] Isolated Firebase Cloud Functions v2 (asia-south1)
    ├── src/
    │   ├── auth/                 (Custom role claims, client/site scoping, user provisioning)
    │   ├── procurement/          (PO workflows, GRN/SRN verification, 2-Check PASS/FAIL engine)
    │   ├── finance/              (Safe Spend Limit guard, OCR scan variance, retention/GST splits)
    │   ├── clientPortal/         (Client-safe projections, quotation approval, snag routing, WPR triggers)
    │   ├── audit/                (Immutable portalAuditLogs & siteSummaries pre-aggregation)
    │   └── bridge/               (Safe one-way event sync to legacy paymentLedger / siteMaterialInward when enabled)
    └── package.json              (Independent firebase-admin + TypeScript build)
```

### How Both Systems Co-Exist Safely Without Interference
1. **Zero Build / Code Coupling:** Neither `frontend/package.json`, `frontend/tsconfig.json`, nor any route in `frontend/app/` is edited. Existing WhatsApp attendance, Face Recognition, Khata, and Vercel deployments remain untouched.
2. **Separate Deployments & URLs:**
   - Existing Admin App stays on its current URL (e.g. `app.yourcompany.com`).
   - New Multi-Portal OS (`portals-app/`) deploys independently (e.g. `portal.yourcompany.com`, with optional subdomains `client.yourcompany.com` / `ops.yourcompany.com`).
3. **Separate Firestore Collections + Safe Read/Write Bridge:**
   - **Read-Only Shared Master Data:** `portals-app` and `functions` read existing `sites`, `workers`, `supervisors`, and `attendanceRecords` without changing their document structure.
   - **Dedicated New Collections:** All new modules store data in isolated collections (`portalUsers`, `purchaseOrders`, `goodsReceipts`, `billSubmissions`, `quotations`, `materialIndents`, `sitePlansAndPhotos`, `projectDocuments`, `clientSnags`, `documentComments`, `portalAuditLogs`, `siteSummaries`).
   - **Controlled One-Way Ledger Bridge (`functions/src/bridge/`):** Only after a bill or milestone is finalized/paid inside the new portal, a Cloud Function optionally writes a tagged entry (`source: 'portal_os'`) into `paymentLedger` / `siteMaterialInward` inside an atomic transaction — keeping existing Site Budget & P&L in sync **without ever altering existing payment logic**.
4. **Rollback Proof:** Because existing logic is untouched, any new portal feature can be rolled out per-site or paused anytime without affecting live daily WhatsApp attendance or Khata entries.
