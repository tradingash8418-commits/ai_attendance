# ⚡ RazorpayX Automated Payout System — Comprehensive Guide & Architecture

---

## 📌 Executive Summary

The **RazorpayX Automated Payout System** replaces manual Google Pay, PhonePe, and offline bank transfers for 100+ workers and supervisors with a single unified bulk disbursement engine. 

Administrators and owners can:
1. **Prepare Batch Payouts** selecting registered workers (with their calculated Hajri wage due balance pre-filled) as well as **ad-hoc / unregistered workers** on-the-fly.
2. Disburse payments to each person's account all at once via **UPI (VPA)** or **Direct Bank Account (IMPS/NEFT)**.
3. Automatically record each disbursement into the **Worker Khata & Financial Ledger** with UTR, timestamps, and audit tags.
4. **Zero-risk testing with Dummy Simulation Mode**: Fully operational right now without an active RazorpayX account. Once credentials are created, entering them in Vercel automatically switches to live transfers with zero code changes.
5. **Race-Condition & Hacker Protection**: Protected by multi-tier atomic concurrency locks, banking idempotency keys, and server-side secret isolation.

---

## 🏗️ System Architecture & Workflow

```mermaid
sequenceDiagram
    autonumber
    actor AdminA as Owner / Admin A
    actor AdminB as Owner / Admin B (Simultaneous)
    participant UI as RazorpayX Payout Hub (Next.js)
    participant API as /api/payments/razorpayx/batch/execute
    participant Lock as Atomic Concurrency Guard (Memory + DB)
    participant Gateway as RazorpayX Engine (Sim / Live)
    participant Ledger as Khata Ledger (Firestore)

    AdminA->>UI: Selects 15 workers + 2 ad-hoc recipients & clicks "Approve & Execute"
    AdminB->>UI: Clicks "Approve & Execute" at the exact same second
    UI->>API: POST with batchId & batch idempotencyKey
    API->>Lock: Acquire Atomic Lock for batchId
    Note over Lock: Admin A acquires lock. Admin B request rejected with HTTP 409 Conflict!
    API-->>AdminB: 409 Conflict: "Race condition prevented! Already being executed."
    loop For each recipient
        API->>Gateway: Check recipient idempotency key & execute payout
        Gateway-->>API: Success (pout_sim_... / pout_live_..., UTR: SIMUTR74839)
        API->>Ledger: Automatically record payment into Khata Ledger
    end
    API->>Lock: Release Atomic Lock
    API-->>UI: 200 OK: 17/17 Processed, Ledger Updated
    UI-->>AdminA: Live Success Report & UTR summary
```

---

## 🌟 Key Features

### 1. Multi-Recipient Batch Payouts
- **Registered Workers**: Integrates directly with attendance summaries. Shows each worker's code, phone number, and net due balance (Hajri wages minus advances). One-click **"Select All Workers with Due Balance"** prepares the entire payroll in seconds.
- **Ad-hoc / Unregistered Workers**: Add any temporary worker, carpenter, mistri, or vendor on-the-fly without forcing prior registration. Specify Name, Mobile, Transfer Mode (UPI ID / UPI Mobile or Bank A/C + IFSC), Amount, Category (`wage`, `advance`, `kharcha`, `bonus`), and Remarks.
- **Inline Editing**: Change amounts or update UPI handles / account numbers directly in the batch table before authorizing.

### 2. Dual Transfer Modes
- **UPI (VPA)**: Instant 24/7 transfers to any UPI handle (`9876543210@paytm`, `worker@oksbi`, `9876543210@upi`).
- **Bank Account (IMPS / NEFT)**: Transfers using Account Number and 11-digit IFSC code (`SBIN0001234`, `HDFC0000001`).

### 3. Automatic Khata Ledger Synchronization
Every single approved payout creates a validated entry in the central `paymentLedger` collection:
- `paidTo`: Recipient's name
- `workerId`: Linked worker ID (for registered workers)
- `category`: `wage` | `advance` | `kharcha` | `bonus`
- `paymentMethod`: `razorpayx`
- `transactionRef`: RazorpayX Payout ID and Bank UTR
- `notes`: Contains batch name, payment mode, and remarks
- `recordedBy`: Admin email with RazorpayX tag

---

## 🔒 Security & Race-Condition Architecture

### How the Multi-Owner Race Condition is Prevented
In construction companies with multiple partners or site owners, two owners might accidentally review and click **"Approve & Execute Payout"** simultaneously. Without protection, workers could receive double payments.

The system prevents this using a **3-tier defense**:

1. **Atomic Concurrency Lock**:
   - The server route `/api/payments/razorpayx/batch/execute` implements a mutex lock on the `batchId`.
   - When Request 1 arrives, it claims the lock with a TTL.
   - If Request 2 arrives while Request 1 is executing, Request 2 is immediately rejected with `HTTP 409 Conflict: "Race condition prevented! Batch is already locked and being executed by Owner Admin."`

2. **Client-Side & Server-Side Idempotency Keys**:
   - Every batch generates a cryptographic UUID idempotency key: `batch_<batchId>_<timestamp>_<random>`.
   - Every individual recipient has their own transaction idempotency key: `wrk_<workerId>_<timestamp>_<random>`.
   - If a network retry occurs or an identical payload is sent twice, the server recognizes the key, skips re-executing bank transfers, and returns the cached confirmation without debiting funds again.

3. **RazorpayX Gateway-Level Banking Idempotency**:
   - In Live mode, every request sends the standard `X-Payout-Idempotency` HTTP header directly to Razorpay's banking switch.
   - Even if duplicate requests reach RazorpayX servers, Razorpay's core banking switch guarantees that account debits happen strictly once.

### Anti-Exploitation & Hacker Protections
- **Zero Frontend Secret Exposure**: The frontend client never has access to RazorpayX API secrets. All gateway calls run strictly in Node.js serverless route handlers (`/api/payments/razorpayx/*`).
- **Strict Server-Side Validation**:
  - Rejects NaN, negative, or zero amounts.
  - Sanitizes and validates UPI formats using regex `^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9]{2,64}$`.
  - Validates Indian IFSC codes using regex `^[A-Z]{4}0[A-Z0-9]{6}$`.
  - Verifies minimum account number length (8-18 digits).
- **HMAC-SHA256 Webhook Verification**:
  - Webhooks from RazorpayX are signed with `x-razorpay-signature`.
  - The server verifies incoming payloads using HMAC-SHA256 with timing-safe comparison before accepting status updates.

---

## 🧪 Simulation Sandbox vs. Live Mode

The system features **automatic environment detection**:

| Feature | Simulation Sandbox Mode (Current) | Live Production Mode (When Ready) |
| :--- | :--- | :--- |
| **Trigger** | Keys omitted, blank, or `RAZORPAYX_SIMULATION_MODE=true` | Real keys in Vercel environment variables |
| **Real Money Debited?** | **NO** (100% safe testing) | **YES** (Real debits from RazorpayX account) |
| **Simulated Balance** | ₹5,00,000 (Adjustable in Sandbox settings) | Real available balance via RazorpayX Banking API |
| **Payout IDs** | Generated realistic IDs (`pout_sim_...`) | Real banking IDs (`pout_...`) |
| **Bank UTR** | Generated reference codes (`SIMUTR...`) | Real RBI banking UTR from receiving bank |
| **Ledger Recording** | **Yes** (Recorded with `[SIMULATION]` tag) | **Yes** (Recorded with `[LIVE]` tag) |
| **Network Latency** | Simulated 250ms–450ms banking latency | Real gateway round-trip time |

---

## 📖 Step-by-Step Administrator Tutorial

### Step 1: Open the RazorpayX Payout Hub
1. Navigate to the **Payments** page in the admin dashboard: `/payments`.
2. Look for the top action bar and click the gradient button: **⚡ RazorpayX Payout Hub**.
3. Alternatively, click the navigation tab: **RazorpayX Instant Payouts ⚡**.
4. To pay a specific worker immediately, find them in the Attendance table and click **Pay via RazorpayX**.

### Step 2: Prepare the Batch
1. **Select Registered Workers**:
   - In the left pane, click the checkbox next to any worker to add them.
   - Or click **"Select All Workers with Due Balance"** to instantly add all workers with money owed.
   - The system automatically loads their calculated attendance Hajri balance as the default payment amount!
2. **Add Ad-hoc / Unregistered Workers**:
   - In the right pane under **"Add Ad-hoc / Unregistered Person"**:
   - Enter Full Name (e.g., `Manoj Driver`).
   - Enter Mobile Number and Amount.
   - Select Transfer Mode: **UPI ID** or **Bank A/C + IFSC**.
   - Select Category (`wage`, `advance`, `kharcha`, `bonus`).
   - Click **Add This Person to Batch**.
3. **Review & Adjust**:
   - Check the **Current Batch Payment Items** table.
   - You can edit any amount, UPI address, or Bank account number on the fly.

### Step 3: Authorize & Execute
1. Click **Proceed to Authorization Screen**.
2. Review the final summary: Total Recipients, Total Payout Amount (₹), and Gateway Mode.
3. Click **Approve & Execute Batch Payout**.
4. Watch the real-time progress indicator as each transfer is dispatched.
5. Once complete, view the success summary with individual UTR numbers.

### Step 4: Audit & Khata Ledger
1. Click **View in Audit History** to see all previous batch disbursements.
2. Visit the **Full History** or **Workers Payment** tabs in `/payments` to verify that all entries are automatically reflected in each worker's ledger!

---

## 🚀 Going Live: RazorpayX Setup & Vercel Deployment

When you are ready to connect your real RazorpayX Business Account, follow these simple steps:

### 1. Register with RazorpayX
1. Visit [https://razorpay.com/x/](https://razorpay.com/x/) and sign up for a **RazorpayX Current Account** or **Virtual Payout Account**.
2. Complete KYC and activate Payouts.

### 2. Generate API Keys
1. In the RazorpayX Dashboard, navigate to **Settings** &rarr; **API Keys**.
2. Click **Generate Key**.
3. Copy your:
   - **Key ID** (e.g., `rzp_live_...`)
   - **Key Secret** (e.g., `AbCdEf123456...`)

### 3. Find Your Account Number
1. In the RazorpayX Dashboard, navigate to **Banking** &rarr; **Accounts**.
2. Copy your **Current / Virtual Account Number** (e.g., `2323230012345678`).

### 4. Setup Webhooks
1. In RazorpayX Dashboard, navigate to **Settings** &rarr; **Webhooks**.
2. Click **Add New Webhook**.
3. Enter Webhook URL:
   ```
   https://your-domain.vercel.app/api/payments/razorpayx/webhook
   ```
4. Enter a Secret Token of your choice (e.g., `contractor_ai_payout_secret_9988`).
5. Under **Active Events**, check:
   - `payout.processed`
   - `payout.reversed`
   - `payout.failed`
   - `payout.updated`
6. Click **Save**.

### 5. Add Environment Variables in Vercel
1. Open your Vercel Project Dashboard: [https://vercel.com/dashboard](https://vercel.com/dashboard).
2. Select your project (`ai-attendance-flax` or your custom domain).
3. Go to **Settings** &rarr; **Environment Variables**.
4. Add the following 5 variables for **Production** and **Preview**:

| Variable Name | Example Value | Description |
| :--- | :--- | :--- |
| `RAZORPAYX_KEY_ID` | `rzp_live_your_actual_key` | RazorpayX API Key ID |
| `RAZORPAYX_KEY_SECRET` | `your_actual_secret_key` | RazorpayX API Key Secret |
| `RAZORPAYX_ACCOUNT_NUMBER` | `2323230099887766` | RazorpayX Business Account Number |
| `RAZORPAYX_WEBHOOK_SECRET` | `contractor_ai_payout_secret_9988` | Webhook verification secret |
| `RAZORPAYX_SIMULATION_MODE` | `false` | Set to `false` for live payouts |

5. Click **Redeploy** on Vercel.
6. The system will immediately detect the live credentials, display the **Live RazorpayX Gateway** badge, and allow real disbursements!

---

## ❓ Frequently Asked Questions (FAQ)

#### Q: Will anything in my current Khata or attendance calculations break?
**No.** All existing attendance calculations, daily rates, manual cash/GPay entries, AI screenshot OCR, and WhatsApp bot flows remain completely intact. RazorpayX entries seamlessly add to the existing Khata ledger under `paymentMethod: 'razorpayx'`.

#### Q: What if a worker gives an invalid UPI ID?
The system performs upfront validation on the client and server. If an invalid format is entered, the batch highlights the row with an orange warning before authorization. In live mode, if the recipient bank rejects the UPI, only that specific item fails while the remaining items in the batch succeed.

#### Q: How can I test failures or edge cases in Simulation Mode?
In the **Setup & Sandbox Guide** tab of the modal, you can review current sandbox balance, verify that payouts are safely simulated, and inspect sample UTR reference codes.

#### Q: Can I pay supervisors or material suppliers through this system?
**Yes.** Use the **Add Ad-hoc Person** form, select `vendor` or `wage` as category, enter their UPI or bank details, and disburse instantly.
