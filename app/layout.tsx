import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GlucoQuest - Glucose Awareness & Healthy Habits for India',
  description:
    'Mobile-first health-education companion helping Indian users manage type 2 diabetes and insulin resistance through food order sequencing, move snacks, and craving swaps.',
  applicationName: 'GlucoQuest',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GlucoQuest',
  },
  openGraph: {
    title: 'GlucoQuest - Glucose Awareness & Healthy Habits',
    description:
      'Learn food sequencing, earn coins with Move Snacks, decode cravings, and chat with your empathetic health companion.',
    type: 'website',
    locale: 'en_IN',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#042f2e',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 flex justify-center text-slate-900 antialiased">
        <div className="w-full max-w-[390px] min-h-screen bg-white shadow-2xl flex flex-col relative border-x border-slate-200">
          {children}
        </div>
      </body>
    </html>
  );
}
