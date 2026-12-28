import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Anek_Latin, IBM_Plex_Mono, Shrikhand } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import { SITE } from '@/lib/content';

const display = Shrikhand({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const text = Anek_Latin({ subsets: ['latin'], axes: ['wdth'], variable: '--font-text' });
const mono = IBM_Plex_Mono({ weight: '400', subsets: ['latin'], variable: '--font-mono', preload: false });

const description =
  'Developer in India. Author of Diorama, an open-source live wallpaper engine in Rust. This page is a paper scene you can take apart, light and reprogram.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Karmanya Veer Sharma', template: '%s · Karmanya Veer Sharma' },
  description,
  alternates: { canonical: './' },
  openGraph: { type: 'website', title: 'Karmanya Veer Sharma', description, url: SITE, siteName: 'Karmanya Veer Sharma' },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#0d1029', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
