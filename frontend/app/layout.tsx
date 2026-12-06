import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Header, TopBar } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { MobileNav } from '@/components/MobileNav';
import { AuthGuard } from '@/components/AuthGuard';

export const metadata: Metadata = {
  title: 'Contractor AI | Construction Workforce Management',
  description: 'AI-powered construction worker attendance & site management platform.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Contractor AI',
  },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
        <body className="bg-white text-[#1a1f36] min-h-screen flex flex-col md:flex-row antialiased pb-16 md:pb-0">
          <Header />
          <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-white">
            <TopBar />
            <main className="flex-grow flex flex-col">
              <AuthGuard>{children}</AuthGuard>
            </main>
            <Footer />
          </div>
          <div className="md:hidden">
            <MobileNav />
          </div>
        </body>
    </html>
  );
}
