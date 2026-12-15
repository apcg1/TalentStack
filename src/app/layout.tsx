import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'TalentStack — Autonomous AI Hiring & Fast-Track Job Network',
  description:
    'Autonomous AI candidate hunting, adaptive Role Knowledge + Applied Logic assessments, 10x branded company hubs, and 3-minute Fast-Track applications.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" data-brand="cobalt" suppressHydrationWarning>
      <body className="min-h-screen power-room-bg text-slate-100 antialiased selection:bg-blue-600 selection:text-white">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
