import { SITE_URL } from "./seo";

export const siteStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: "JustKnown", description: "ECET 2027 preparation platform for AP polytechnic students with mock tests, PYQs, study materials, and AI doubt solving.", publisher: { "@id": `${SITE_URL}/#organization` }, inLanguage: "en-IN" },
    { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "JustKnown", url: SITE_URL, logo: `${SITE_URL}/logo.svg`, description: "Educational technology platform for ECET 2027 preparation.", sameAs: ["https://www.instagram.com/justknown_2027", "https://youtube.com/@justknown-2027"], contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: "justforknowingjk@gmail.com" }, areaServed: { "@type": "State", name: "Andhra Pradesh" } },
    { "@type": "EducationalOrganization", "@id": `${SITE_URL}/#educational`, name: "JustKnown", url: SITE_URL, educationalLevel: "Diploma (Polytechnic)", teaches: ["Civil Engineering", "Mechanical Engineering", "Electronics and Communication Engineering", "Electrical Engineering", "Computer Science and Engineering"] },
    { "@type": "Course", "@id": `${SITE_URL}/#ecet-course`, name: "ECET 2027 Preparation", description: "Online ECET 2027 preparation with branch-specific mock tests, previous year questions, study materials, and performance analytics.", url: `${SITE_URL}/tests`, provider: { "@id": `${SITE_URL}/#organization` }, courseMode: "online", isAccessibleForFree: true, educationalLevel: "Diploma Level" },
  ],
};

export function pricingStructuredData(pricing: { basic: number; plus: number; pro: number }) {
  return {
    "@context": "https://schema.org", "@type": "OfferCatalog", name: "JustKnown ECET 2027 plans", url: `${SITE_URL}/pricing`,
    itemListElement: [
    { "@type": "Offer", name: "Free Plan", price: String(pricing.basic), priceCurrency: "INR", url: `${SITE_URL}/pricing`, availability: "https://schema.org/InStock" },
    { "@type": "Offer", name: "Plus Plan", price: String(pricing.plus), priceCurrency: "INR", url: `${SITE_URL}/pricing`, availability: "https://schema.org/InStock", description: "One year of Plus access." },
    { "@type": "Offer", name: "Pro Plan", price: String(pricing.pro), priceCurrency: "INR", url: `${SITE_URL}/pricing`, availability: "https://schema.org/InStock", description: "One year of Pro access including AI doubt solving and WAR MODE." },
    ],
  };
}
