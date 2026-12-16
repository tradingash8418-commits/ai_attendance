# Portal UI & Feature Design Specification (SOP-Aligned)

> **Purpose:** Visual and functional screen-by-screen blueprint aligned with [MULTI_PORTAL_DIGITAL_OS_PLAN.md](./MULTI_PORTAL_DIGITAL_OS_PLAN.md) and [COMPANY_OPERATIONS_SOP_MANUAL.md](./COMPANY_OPERATIONS_SOP_MANUAL.md).
> **Design System:** Clean Stripe-inspired layout (`#f7f9fc` background, `#ffffff` bordered cards `#e3e8ee`, crisp `#1a1f36` headings, `#635bff` primary accent, `#00875a` credit/pass green, tabular numbers, zero clutter).

---

## 1. Navigation & Screen Map Across Portals

| Portal | Target Users | Primary Home Screen | Core Tabs / Screens |
| :--- | :--- | :--- | :--- |
| **Founder God View (`/admin`)** | Company Founder | Exception & Cash Overview | 1. **Exception Inbox** (`> ₹50k` & `> 48h` Stuck)<br>2. **Site Budget & Profit Forecast**<br>3. **Khata & RazorpayX Treasury**<br>4. **Global Audit Log** (Before/After diffs)<br>5. **User Roles & Portal Access** |
| **Client Portal (`/client`)** | Business Owner Clients | Project Progress Snapshot | 1. **Overview & Milestones** (`Base + GST`, Paid, Balance)<br>2. **Quotations & Extra Work Approvals**<br>3. **Curated Site Progress Gallery** (Area-wise)<br>4. **Financial Statement & PDF Download**<br>5. **Document Locker & Snag Desk** |
| **Accountant Desk (`/finance`)** | Accountants / Payables | Verification & Audit Queue | 1. **Split-Screen Bill Audit** (`Scan Left` vs `OCR/Values Right`)<br>2. **Vendor Payout Runs** (`PASS` bills, Split GST/Retention/TDS, UTR)<br>3. **Safe Spend Limit & Margin Guard**<br>4. **Client Milestone (`RA`) Receipts & GST Register**<br>5. **Vendor KYC Approvals** |
| **Operations Console (`/ops`)** | Operations / Project Managers | Multi-Site Execution Board | 1. **Weekly Plan (`WPR`) & Task Tracker**<br>2. **Material Indents & 3-Quote Comparison**<br>3. **Purchase Orders (`PO`) & `GRN`/`SRN` Approvals**<br>4. **Site Photos Curation (`Show to Client`)**<br>5. **Snags & Client WPR PDF Sender** |
| **Supervisor Mobile App (`/supervisor`)** | On-Site Supervisors | 4-Button Daily Field Screen | 1. **+ Receive Material (`GRN`)** + Challan Photo<br>2. **+ Contractor Work (`SRN`)** + Measurement Sheet<br>3. **+ Upload Area Site Photos** (Offline queue)<br>4. **+ Petty / Urgent Bill (`<= ₹5k`)** & Material Request<br>5. **Today's Attendance Check & 7 PM Task `%` Slider** |
| **Vendor Link (`/vendor`)** | Material Suppliers & Thikedars | My POs & Invoices | 1. **KYC Onboarding Form**<br>2. **Open POs (`Accept PO`) & Quotes**<br>3. **Upload Tax Invoice** (Instant PO/GRN Check)<br>4. **Payment & UTR Status Tracker** |

---

## 2. Exact UI Rules by Screen (Simplicity & Confidentiality)

1. **Split-Screen Accountant Audit (No Blind Approvals):**
   - Left 45%: High-res zoomable PDF/photo scan of invoice or challan.
   - Right 55%: Auto-extracted OCR values vs Typed Base, GST%, TDS, Retention%, plus live green/red **`PO Check`** & **`GRN/SRN Check`** badges and **`Send Back for Correction`** button.
2. **Supervisor Mobile-First Simplicity:**
   - Maximum 4 big action tiles on launch screen (`GRN`, `SRN`, `Area Photo`, `Petty/Indent`), sticky site selector at top, and 1-thumb sliders for daily `% complete`.
3. **White-Label Client Experience:**
   - Never displays contractor internal costs, target budgets, profit margins, worker daily rates, or raw uncurated site photos.
   - Always highlights: **Approved Scope**, **Visual Progress**, **Pending Decisions (Quotes/Samples)**, and **Clean Financial Statement PDF**.
4. **Founder God View Calmness:**
   - Normal budgeted activity (`<= ₹50k`, within `Safe Spend Limit`, `< 48h`) stays out of the Founder's approval inbox and appears cleanly in the searchable **Audit Log** & **Site Cash Flow Forecast**.
