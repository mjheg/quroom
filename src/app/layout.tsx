import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuRoom — Live Quiz Game",
  description: "실시간 퀴즈 게임 플랫폼. 무료로 퀴즈를 만들고 친구들과 함께 플레이하세요!",
  keywords: ["quiz", "kahoot", "퀴즈", "실시간", "게임", "교육", "quroom"],
  openGraph: {
    title: "QuRoom — Live Quiz Game",
    description: "실시간 퀴즈 게임. 무료, 빠름, 재미있음!",
    type: "website",
    siteName: "QuRoom",
    locale: "ko_KR",
  },
  twitter: {
    card: "summary_large_image",
    title: "QuRoom — Live Quiz Game",
    description: "실시간 퀴즈 게임. 무료, 빠름, 재미있음!",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "QuRoom",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0a0015",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/favicon.svg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#0a0015] text-white min-h-dvh font-[Poppins,sans-serif] overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
