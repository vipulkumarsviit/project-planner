// Next.js Global Styles
import './globals.css';
import '../styles/global-legacy.css';
import '../styles/App.css';

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Project Planner',
  description: 'AI-Powered Project Decomposition (Rule-Based | Deterministic)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
