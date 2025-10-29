import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Freelance Call Control Agent',
  description:
    'Coordinate customer outreach with an intelligent dashboard for freelance callers.'
};

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
