import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import TabTitleMarquee from "@/components/TabTitleMarquee";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SAR Calculator",
  description: "Calculate SAR worksheets (AWA, ASW, Wind Current, Leeway, Datum, Sweep Width, Effort Allocation) and plot the resulting search area on an interactive OpenSeaMap sea chart.",
  keywords: ["SAR", "search and rescue", "sea map", "AWA", "ASW", "leeway", "datum", "search planning", "OpenSeaMap"],
  authors: [{ name: "SAR Mission Planning Workbench" }],
  openGraph: {
    title: "SAR Mission Planning Workbench",
    description: "SAR worksheet calculator with interactive sea map",
    url: "https://chat.z.ai",
    siteName: "Z.ai",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SAR Mission Planning Workbench",
    description: "SAR worksheet calculator with interactive sea map",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}
      >
        {children}
        <TabTitleMarquee />
        <Toaster />
        <SonnerToaster richColors position="top-right" />
      </body>
    </html>
  );
}
