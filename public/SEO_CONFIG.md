# JustKnown SEO Configuration

This document outlines the SEO infrastructure implemented for JustKnown - ECET 2027 Preparation Platform.

## Overview

JustKnown is now fully configured for search engine optimization and AI model access with the following files:

1. **sitemap.xml** - XML Sitemap for search engine crawling
2. **robots.txt** - Crawling directives and policies
3. **llms.txt** - AI/LLM model access policy
4. **schema.org.json** - Structured data (JSON-LD)
5. **layout.tsx** - Updated with JSON-LD head script

---

## 1. Sitemap.xml

**Location:** `/public/sitemap.xml`

### Purpose
Provides search engines with a complete map of all indexable pages and their crawl priorities.

### Content Includes
- **Homepage** - Priority 1.0 (highest)
- **Public Pages** - Pricing, Terms, Privacy, Leaderboard, Challenge (0.5-0.9)
- **Auth Pages** - Login, Register (0.3, blocked by robots.txt)
- **Protected Features** - Dashboard, Tests, Daily Test, War Mode, Chat, Notes (0.6-0.8)
- **Info Pages** - About, FAQ, How to Use, Contact (0.5-0.7)
- **Material Pages** - Formulas, Notes (0.7)

### Update Strategy
- Update `lastmod` date when content changes
- Adjust `priority` based on business importance
- Change `changefreq` (daily for leaderboard, weekly for tests, monthly for materials)

### SEO Benefits
✅ Faster indexing of new pages  
✅ Priority signals to Google  
✅ Refresh frequency hints  
✅ Better crawl budget usage

---

## 2. Robots.txt

**Location:** `/public/robots.txt`

### Purpose
Controls which pages search engines and bots can crawl.

### Key Configurations

#### Public Access (All Bots)
```
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /(auth)/
Disallow: /dashboard
Disallow: /profile
Disallow: /test/
```

#### Blocked Bots
- MJ12bot, AhrefsBot, SemrushBot, DotBot
- These are known aggressive crawlers

#### Rate Limiting
```
Crawl-delay: 1 (1 second between requests)
Cache-Control: public, max-age=86400
```

### Why These Rules?

| Path | Rule | Reason |
|------|------|--------|
| `/api/` | Disallow | Prevents bot overload on API endpoints |
| `/admin/` | Disallow | Protects admin panel from indexing |
| `/(auth)/` | Disallow | Login/register shouldn't be indexed |
| `/dashboard` | Disallow | User-specific, not SEO relevant |
| `/profile` | Disallow | Personal data protection |
| `/test/[id]` | Disallow | Dynamic user-specific content |

### Public Pages (Indexed)
✅ Homepage  
✅ Pricing  
✅ Terms & Privacy  
✅ Leaderboard  
✅ Challenge  
✅ Info pages  
✅ Materials  

---

## 3. llms.txt

**Location:** `/public/llms.txt`

### Purpose
Specifies guidelines for AI/LLM models and large language models accessing your content.

### Key Policies

#### ✅ Allowed Use Cases
- Indexing and search optimization
- Educational research and analytics
- Content analysis and aggregation
- Competitive analysis

#### ❌ Prohibited Use Cases
- Reproducing test questions verbatim
- Scraping user progress data
- Extracting payment information
- Creating competing platforms

#### Rate Limits
- Max crawl rate: 1 request/second
- Max concurrent: 5 requests
- Daily limit: 100,000 requests

#### Attribution Requirements
When referencing JustKnown:
```
Source: JustKnown (https://justknown.vercel.app)
Service: ECET 2027 Preparation Platform
Category: Educational Technology
```

### LLM Integration Benefits
✅ Compliance with AI provider guidelines  
✅ Intellectual property protection  
✅ Controlled data access  
✅ Professional AI partnerships

---

## 4. Schema.org Structured Data

**Location:** `/public/schema.org.json` + `src/app/layout.tsx`

### Purpose
Implements JSON-LD structured data for rich snippets, voice search, and semantic understanding.

### Schema Types Implemented

#### 1. **WebSite** Schema
```json
{
  "@type": "WebSite",
  "url": "https://justknown.vercel.app",
  "name": "JustKnown",
  "potentialAction": {
    "@type": "SearchAction",
    "target": "https://justknown.vercel.app/search?q={search_term_string}"
  }
}
```
✅ Enables site search box in Google

#### 2. **Organization** Schema
```json
{
  "@type": "Organization",
  "name": "JustKnown",
  "logo": "https://justknown.vercel.app/logo.svg",
  "contactPoint": {...},
  "address": {"addressCountry": "IN", "addressRegion": "Andhra Pradesh"}
}
```
✅ Displays org info in search results  
✅ Knowledge panel eligibility

#### 3. **EducationalOrganization** Schema
```json
{
  "@type": "EducationalOrganization",
  "educationalLevel": "Diploma (Polytechnic)",
  "teaches": ["Civil Engineering", "Mechanical Engineering", ...]
}
```
✅ Identifies as education provider  
✅ Voice search optimization

#### 4. **Course** Schema
```json
{
  "@type": "Course",
  "name": "ECET 2027 Complete Preparation Course",
  "courseMode": "Online",
  "isAccessibleForFree": true,
  "educationalLevel": "Diploma Level"
}
```
✅ Course discovery in Google  
✅ Pricing details in SERP

#### 5. **FAQPage** Schema
```json
{
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "What is JustKnown?",
      "acceptedAnswer": {...}
    }
  ]
}
```
✅ FAQ rich snippets  
✅ Better CTR in search

#### 6. **AggregateOffer** Schema
```json
{
  "@type": "AggregateOffer",
  "priceCurrency": "INR",
  "offers": [
    {"@type": "Offer", "price": "0", "name": "Free Plan"},
    {"@type": "Offer", "price": "99", "name": "10 Month Basic"}
  ]
}
```
✅ Pricing display in Google  
✅ Product listing enhancement

#### 7. **BreadcrumbList** Schema
✅ Enhanced navigation in search results

#### 8. **LocalBusiness** Schema
✅ Local search visibility  
✅ Service area targeting

---

## 5. Implementation in layout.tsx

### JSON-LD Script Tag Added
```tsx
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{
    __html: JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [/* structured data */]
    })
  }}
/>
```

### Location
- Placed in `<head>` section for proper parsing
- Comprehensive @graph structure for interconnected data

### Benefits
✅ Single source of truth for schema data  
✅ Automatic in every page  
✅ JSON-LD safe from HTML parsing issues

---

## SEO Impact Summary

### Immediate Benefits (0-7 days)
- ✅ Search engines can crawl your entire site efficiently
- ✅ LLMs respect your content guidelines
- ✅ Structured data helps semantic understanding

### Short-term Benefits (1-4 weeks)
- ✅ Rich snippets appear in search results
- ✅ FAQ snippets display for common questions
- ✅ Pricing shows in product listings
- ✅ Better crawl efficiency = faster indexing

### Long-term Benefits (1-3 months)
- ✅ Improved rankings for "ECET 2027 preparation"
- ✅ Better voice search visibility
- ✅ Higher CTR from enhanced SERP features
- ✅ Knowledge panel eligibility
- ✅ Featured snippets potential

---

## Verification Checklist

### Google Search Console
- [ ] Add sitemap in Google Search Console
- [ ] Submit robots.txt for review
- [ ] Monitor crawl stats
- [ ] Check structured data validation

### Testing Tools
- [ ] Validate XML sitemap: https://www.xml-sitemaps.com/validate-xml-sitemap.html
- [ ] Test robots.txt: https://www.seobility.net/en/robotstxt-checker/
- [ ] Validate JSON-LD: https://validator.schema.org/
- [ ] Check rich snippets: https://search.google.com/test/rich-results

### Bing Webmaster Tools
- [ ] Submit sitemap to Bing
- [ ] Verify structured data
- [ ] Monitor crawl patterns

---

## Maintenance Guidelines

### Monthly Tasks
1. Review sitemap coverage
2. Update `lastmod` dates for changed content
3. Monitor Google Search Console for errors
4. Check for broken links in sitemap

### Quarterly Tasks
1. Update priority values based on traffic
2. Add new pages to sitemap
3. Review and update FAQ schema
4. Audit structured data with testing tools

### When Adding New Features
1. Add new routes to sitemap.xml
2. Update robots.txt disallow rules if needed
3. Add schema for new content types
4. Test with Google Rich Results Test

---

## Files Summary

| File | Type | Purpose | Priority |
|------|------|---------|----------|
| `sitemap.xml` | XML | Site structure mapping | High |
| `robots.txt` | TXT | Crawl directives | High |
| `llms.txt` | TXT | AI policy | Medium |
| `schema.org.json` | JSON | Structured data reference | Medium |
| `layout.tsx` (updated) | TSX | JSON-LD implementation | High |

---

## Keywords Targeted

**Primary:**
- ECET 2027 preparation
- ECET entrance exam
- AP ECET mock tests
- Polytechnic entrance exam

**Secondary:**
- Civil engineering preparation
- Mechanical engineering mock test
- Electronics engineering ECET
- Electrical engineering exam
- CSE entrance exam

**Long-tail:**
- Best ECET preparation platform
- Free ECET mock tests
- ECET previous year questions
- ECET daily practice tests

---

## Contact & Support

For SEO questions or updates:
- Email: justforknowingjk@gmail.com
- Website: https://justknown.vercel.app/contact
- Check our Privacy Policy: https://justknown.vercel.app/privacy

<!-- Replace this email with your original support/contact email later if needed. -->

---

**Last Updated:** 2026-07-10  
**Version:** 1.0  
**Status:** Production Ready ✅