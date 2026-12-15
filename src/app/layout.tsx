import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TalentStack | AI-Automated Hiring Without the Job Board Tax',
  description:
    'Generate job posts in seconds and screen top candidates automatically with AI at flat, predictable pricing.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
