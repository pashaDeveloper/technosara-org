import Auth from "./auth";
import Header from "@/components/shared/header/Header";
import { CardNavigation } from "@/components/shared/CardLink";
import Providers from "./providers";
import "./globals.css";
import "./orange-preview.css";
import { Toaster } from "react-hot-toast";
import { brand } from "@/config/brand";

export const metadata = {
  metadataBase: new URL(brand.url),
  title: "تکنوسرا | فروشگاه کنسول و بازی",
  description:
    "فروشگاه تکنوسرا؛ خرید کنسول، بازی و تجهیزات گیمینگ. محصولات را مقایسه کنید و بازی بعدی خود را پیدا کنید.",
  openGraph: {
    title: "تکنوسرا | فروشگاه کنسول و بازی",
    description:
      "فروشگاه تکنوسرا؛ خرید کنسول، بازی و تجهیزات گیمینگ. محصولات را مقایسه کنید و بازی بعدی خود را پیدا کنید.",
    url: brand.url,
    siteName: "فروشگاه تکنوسرا",
    images: [{ url: brand.image, alt: brand.name }],
    locale: "fa_IR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    site: `@${brand.handle}`,
    creator: `@${brand.handle}`,
    title: "تکنوسرا | فروشگاه کنسول و بازی",
    description:
      "فروشگاه تکنوسرا؛ خرید کنسول، بازی و تجهیزات گیمینگ. محصولات را مقایسه کنید و بازی بعدی خود را پیدا کنید.",
    images: [brand.image],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="preload" href="/fonts/vazir/Vazir-Regular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <Providers>
          <CardNavigation>
            <Auth>
              <Header />
              {children}
            </Auth>
          </CardNavigation>
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
