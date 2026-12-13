import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Noto_Sans_Devanagari, JetBrains_Mono, Baloo_2 } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
});

// Display face: Baloo 2 has proper Devanagari, so Hindi school-name headings
// render in a designed rounded face instead of a fallback sans.
const baloo = Baloo_2({
  subsets: ['devanagari', 'latin'],
  weight: ['600', '700', '800'],
  variable: '--font-baloo',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-devanagari',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

// API origin ko pehle se garam karo: browser TLS/handshake pehle hi kar lega,
// isliye pehli data call par connection delay nahi hoga (instant feel).
const apiOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() ?? '';
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
})();

export const metadata: Metadata = {
  title: 'प्रज्ञा मित्र (Pragya Mitra) - स्कूल एडमिशन इन्क्वायरी सिस्टम',
  description:
    'मल्टी-स्कूल सबडोमेन आइसोलेशन, पब्लिक एडमिशन फॉर्म, व्हाट्सएप नोटिफिकेशन और एडमिन लीड ट्रैकिंग के साथ द्विभाषी (हिंदी + इंग्लिश) स्कूल एडमिशन इन्क्वायरी सिस्टम।',
  openGraph: {
    title: 'प्रज्ञा मित्र (Pragya Mitra) - स्कूल एडमिशन इन्क्वायरी सिस्टम',
    description:
      'मल्टी-स्कूल सबडोमेन आइसोलेशन, पब्लिक एडमिशन फॉर्म, व्हाट्सएप नोटिफिकेशन और एडमिन लीड ट्रैकिंग के साथ द्विभाषी (हिंदी + इंग्लिश) स्कूल एडमिशन इन्क्वायरी सिस्टम।',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'प्रज्ञा मित्र (Pragya Mitra) - स्कूल एडमिशन इन्क्वायरी सिस्टम',
    description:
      'मल्टी-स्कूल सबडोमेन आइसोलेशन, पब्लिक एडमिशन फॉर्म, व्हाट्सएप नोटिफिकेशन और एडमिन लीड ट्रैकिंग के साथ द्विभाषी (हिंदी + इंग्लिश) स्कूल एडमिशन इन्क्वायरी सिस्टम।',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="hi"
      className={`${plusJakarta.variable} ${notoDevanagari.variable} ${jetbrainsMono.variable} ${baloo.variable}`}
    >
      <head>
        {apiOrigin && (
          <>
            <link rel="preconnect" href={apiOrigin} />
            <link rel="dns-prefetch" href={apiOrigin} />
          </>
        )}
      </head>
      <body
        suppressHydrationWarning
        className="bg-surface-muted text-fg font-sans antialiased selection:bg-marigold-700 selection:text-white"
      >
        {children}
      </body>
    </html>
  );
}
