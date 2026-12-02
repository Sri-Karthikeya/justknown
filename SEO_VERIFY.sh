#!/usr/bin/env bash
# JustKnown SEO Implementation Verification Script
# This script verifies all SEO files are properly configured

echo "=================================================="
echo "    JustKnown SEO Implementation Verification"
echo "=================================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Track results
PASSED=0
FAILED=0

# Function to check file existence and size
check_file() {
    local file=$1
    local min_size=$2
    local description=$3
    
    if [ -f "$file" ]; then
        size=$(wc -c < "$file")
        if [ $size -ge $min_size ]; then
            echo -e "${GREEN}✓${NC} $description"
            echo "  Location: $file"
            echo "  Size: $size bytes"
            ((PASSED++))
        else
            echo -e "${RED}✗${NC} $description - File too small"
            echo "  Location: $file"
            echo "  Size: $size bytes (expected min: $min_size)"
            ((FAILED++))
        fi
    else
        echo -e "${RED}✗${NC} $description - File not found"
        echo "  Location: $file"
        ((FAILED++))
    fi
    echo ""
}

# Function to check file content
check_content() {
    local file=$1
    local search_term=$2
    local description=$3
    
    if grep -q "$search_term" "$file" 2>/dev/null; then
        echo -e "${GREEN}✓${NC} $description"
        ((PASSED++))
    else
        echo -e "${RED}✗${NC} $description"
        ((FAILED++))
    fi
    echo ""
}

echo "Checking SEO Configuration Files..."
echo ""

# Check sitemap.xml
check_file "public/sitemap.xml" 4000 "Sitemap XML"
check_content "public/sitemap.xml" "<urlset" "Sitemap contains URL set"
check_content "public/sitemap.xml" "https://justknown.vercel.app/" "Sitemap includes homepage"
check_content "public/sitemap.xml" "/pricing" "Sitemap includes pricing page"
check_content "public/sitemap.xml" "sitemap/0.9" "Sitemap has proper schema"

# Check robots.txt
check_file "public/robots.txt" 500 "Robots.txt"
check_content "public/robots.txt" "User-agent" "Robots includes user-agent"
check_content "public/robots.txt" "Disallow: /api/" "Robots blocks API endpoints"
check_content "public/robots.txt" "Sitemap: https://justknown.vercel.app/sitemap.xml" "Robots references sitemap"

# Check llms.txt
check_file "public/llms.txt" 1500 "LLMs.txt"
check_content "public/llms.txt" "Access Policy" "LLMs file includes access policy"
check_content "public/llms.txt" "Rate Limiting" "LLMs file includes rate limits"
check_content "public/llms.txt" "contact@justknown.vercl.app" "LLMs file includes contact"

# Check schema.org.json
check_file "public/schema.org.json" 10000 "Schema.org JSON"
check_content "public/schema.org.json" "@context" "Schema includes @context"
check_content "public/schema.org.json" "EducationalOrganization" "Schema includes educational type"
check_content "public/schema.org.json" "FAQPage" "Schema includes FAQ type"

# Check layout.tsx updates
check_content "src/app/layout.tsx" "application/ld+json" "Layout has JSON-LD script"
check_content "src/app/layout.tsx" "@graph" "Layout has @graph structure"
check_content "src/app/layout.tsx" "verification" "Layout has Google verification"

# Check documentation
check_file "public/SEO_CONFIG.md" 5000 "SEO Configuration Document"
check_file "public/SEO_SUMMARY.md" 3000 "SEO Summary Document"

echo ""
echo "=================================================="
echo "                  Summary Report"
echo "=================================================="
echo -e "${GREEN}Passed:${NC} $PASSED"
echo -e "${RED}Failed:${NC} $FAILED"

if [ $FAILED -eq 0 ]; then
    echo ""
    echo -e "${GREEN}✓ All SEO files are properly configured!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Deploy to production"
    echo "2. Submit sitemap.xml to Google Search Console"
    echo "3. Submit sitemap.xml to Bing Webmaster Tools"
    echo "4. Test with: https://search.google.com/test/rich-results"
    echo "5. Monitor performance in Search Console"
else
    echo ""
    echo -e "${RED}✗ Some checks failed. Please review above.${NC}"
fi

echo ""
echo "Implementation Date: 2026-07-10"
echo "=================================================="