import { NextResponse } from 'next/server';
import { RazorpayXServer } from '@/services/razorpayx.server';

/**
 * GET /api/payments/razorpayx/status
 * Returns RazorpayX environment status, simulation indicator, and account details.
 */
export async function GET() {
  try {
    const status = RazorpayXServer.getConfigStatus();
    return NextResponse.json(status, { status: 200 });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error('[API /api/payments/razorpayx/status] Error:', error);
    return NextResponse.json(
      {
        isLiveConfigured: false,
        isSimulation: true,
        accountNumber: 'SIM-ACC-789012',
        balance: 500000,
        currency: 'INR',
        canExecuteLive: false,
        environmentMessage: 'Error checking RazorpayX configuration. Running in simulation mode.',
        error: errorMsg,
      },
      { status: 200 }
    );
  }
}
