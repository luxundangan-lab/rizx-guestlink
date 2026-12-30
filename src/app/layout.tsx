import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RIZX GUESTLINK — Digital Guestbook & WhatsApp Invitation Manager",
  description:
    "Satu dashboard untuk mengelola tamu, membuat undangan personal, membagikan link melalui WhatsApp, dan memantau RSVP.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f8fafc] font-sans text-slate-900 antialiased">{children}</body>
    </html>
  );
}
