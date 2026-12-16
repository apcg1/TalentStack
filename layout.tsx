import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export const metadata: Metadata = {
  title: 'TalentStack — Direct Hiring & Talent Platform',
  description:
    'Connect directly with pre-vetted candidates and manage your entire hiring pipeline in one streamlined workspace.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" data-brand="cobalt" suppressHydrationWarning>
      <body className="min-h-screen power-room-bg text-slate-100 antialiased selection:bg-blue-600 selection:text-white flex flex-col">
        <Navbar />
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
