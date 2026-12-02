import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MOTHERSHIP // SHIP MAINFRAME & DIRECTIVES TERMINAL",
  description:
    "Retro-futuristic CRT terminal companion for in-person Mothership RPG sessions.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0a0c0a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-dvh bg-[#0a0c0a] text-[#33ff66] font-mono antialiased overflow-x-hidden">
        <div className="crt-scanlines" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
