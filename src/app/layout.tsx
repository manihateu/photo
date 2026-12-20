import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { wedding } from "@/lib/config";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

const body = Manrope({
  variable: "--font-body",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${wedding.name1} и ${wedding.name2} — ${wedding.title}`,
  description: `${wedding.tagline} Смотрите и скачивайте фотографии и видео со свадьбы ${wedding.name1} и ${wedding.name2}.`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${display.variable} ${body.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
