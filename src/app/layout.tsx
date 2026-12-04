import Script from "next/script";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#003366",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: {
    default: "Portal GenBI Purwokerto",
    template: "%s | Portal GenBI Purwokerto",
  },
  description:
    "Sistem Informasi Absensi, Laporan Media Sosial, Prestasi, dan Evaluasi Keaktifan Anggota GenBI Purwokerto (UMP, UIN Saizu, dan Unsoed).",
  applicationName: "Portal GenBI Purwokerto",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Portal GenBI Purwokerto",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/pwa-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/pwa-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/logo%20genbi.png", type: "image/png" },
    ],
    shortcut: ["/icons/favicon-32.png"],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col bg-[#F8FAFC] text-slate-900"
        suppressHydrationWarning
      >
        {children}
        <Script src="/pwa-install.js" strategy="beforeInteractive" />
      </body>
    </html>
  );
}
