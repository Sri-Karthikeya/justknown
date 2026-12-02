
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/hooks/useAuth";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import "@/styles/globals.css";
import { Analytics } from '@vercel/analytics/react'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import SmoothScroll from '@/components/SmoothScroll'
import { SITE_URL, OG_IMAGE } from "@/lib/seo";
import { siteStructuredData } from "@/lib/structured-data";
import TrialExpiryMonitor from "@/components/auth/TrialExpiryMonitor";




export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: SITE_URL },
  title: "JustKnown — ECET 2027 Preparation",
  description:
    "The best ECET 2027 preparation platform for AP diploma students. Branch-specific tests, PYQs, daily tests, and AI-powered doubt solving.",
  keywords: "ECET 2027, ECET preparation, AP ECET, CME mock test, ECE ECET, diploma engineering",
  openGraph: {
    title: "JustKnown — Crack ECET 2027",
    description: "The #1 ECET 2027 preparation platform for AP polytechnic students",
    type: "website",
    siteName: "JustKnown",
    url: SITE_URL,
    locale: "en_IN",
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "JustKnown ECET 2027 preparation platform" }],
  },
  twitter: { card: "summary_large_image", images: [OG_IMAGE] },
  robots: "index, follow",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.svg",
    apple: "/logo.svg",
  },
  verification: {
    google: "googleda70ea771fab8abc",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#17181B",
};


export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = cookies();
  const theme = cookieStore.get("jk_theme")?.value === "light" ? "light" : "dark";

  return (
    <html lang="en" className={theme}>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteStructuredData) }} />
        {/* Schema.org Structured Data - JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  "@id": "https://justknown.vercel.app/#website",
                  "url": "https://justknown.vercel.app",
                  "name": "JustKnown",
                  "description": "ECET 2027 Preparation Platform for AP polytechnic students",
                  "publisher": { "@id": "https://justknown.vercel.app/#organization" },
                  "potentialAction": {
                    "@type": "SearchAction",
                    "target": "https://justknown.vercel.app/search?q={search_term_string}",
                    "query-input": "required name=search_term_string"
                  }
                },
                {
                  "@type": "Organization",
                  "@id": "https://justknown.vercel.app/#organization",
                  "name": "JustKnown",
                  "url": "https://justknown.vercel.app",
                  "logo": "https://justknown.vercel.app/logo.svg",
                  "description": "Educational Technology Platform for ECET 2027",
                  "contactPoint": {
                    "@type": "ContactPoint",
                    "contactType": "Customer Support",
                    "email": "justforknowingjk@gmail.com"
                    // Replace with your original support/contact email later if needed.
                  },
                  "address": {
                    "@type": "PostalAddress",
                    "addressCountry": "IN",
                    "addressRegion": "Andhra Pradesh"
                  }
                },
                {
                  "@type": "EducationalOrganization",
                  "@id": "https://justknown.vercel.app/#educational",
                  "name": "JustKnown",
                  "url": "https://justknown.vercel.app",
                  "educationalLevel": "Diploma (Polytechnic)",
                  "teaches": ["Civil Engineering", "Mechanical Engineering", "Electronics", "Electrical Engineering", "Computer Science"]
                }
              ]
            })
          }}
        />
      </head>
      <body>
        <AuthProvider>
          <TrialExpiryMonitor />
          {/* Global Navbar — appears on every page */}
          <Navbar />

          {/* Page content — pb-28 on mobile so content clears the floating island */}
          <div className="md:pb-0 pb-28 md:pt-20">
            <GoogleAnalytics />
    <SmoothScroll>

            {children}
            <Analytics /> 
    </SmoothScroll>
          </div>

          {/* Global Footer — auto-hides on dashboard pages */}
          <Footer />

          <Toaster
            position="top-center"
            toastOptions={{
              style: {
                background: "#1E2023",
                color: "#EEECE7",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: "12px",
                fontFamily: "Plus Jakarta Sans, sans-serif",
                fontSize: "14px",
              },
              success: { iconTheme: { primary: "#4ADE80", secondary: "#1E2023" } },
              error:   { iconTheme: { primary: "#F2555A", secondary: "#1E2023" } },
            }}
          />
        </AuthProvider>
      </body>
    </html>
  );
}
