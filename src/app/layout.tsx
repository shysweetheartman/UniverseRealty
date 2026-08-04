import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/components/SessionProvider";
import { TopBar } from "@/components/TopBar";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Universe Realty",
  description: "Buy parcels across the solar system and collect rent forever.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} starfield antialiased`}
      >
        <SessionProvider>
          <TopBar />
          <main className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-6">
            {children}
          </main>
        </SessionProvider>
      </body>
    </html>
  );
}
