import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { OfflineAgent } from "@/components/OfflineAgent";
import { LangProvider } from "@/lib/i18n";

const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin"],
});

// Devanagari covers Hindi and Marathi; other scripts are added when their languages are.
const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
});

export const metadata: Metadata = {
  title: "ASHA Awaaz",
  description: "Speak the visit, the form fills itself. A voice-first app for ASHA workers.",
  applicationName: "ASHA Awaaz",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b6f60",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${notoSans.variable} ${notoDevanagari.variable} antialiased`}>
        <LangProvider>
          <OfflineAgent />
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
