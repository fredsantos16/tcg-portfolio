import type { Metadata, Viewport } from "next";
import { Manrope, Sofia_Sans } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const tondu = localFont({
  src: "../../public/fonts/tondu.woff2",
  variable: "--font-tondu",
  weight: "400",
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sofiaSans = Sofia_Sans({
  variable: "--font-sofia",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  title: "Riftbound Portfolio · SealedUp",
  description:
    "Coleção privada Riftbound com valor EUR, amigos e scan de cartas — SealedUp",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SealedUp",
  },
};

export const viewport: Viewport = {
  themeColor: "#002d33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-PT">
      <body
        className={`${manrope.variable} ${sofiaSans.variable} ${tondu.variable} safe-area-x font-sans antialiased`}
      >
        {children}
      </body>
    </html>
  );
}