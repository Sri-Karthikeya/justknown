/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["firebase-admin", "argon2", "tesseract.js"],
    outputFileTracingIncludes: {
      "/api/payments/[id]/submit": ["./ocr-data/**"],
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "api.kodama.sh" },
    ],
  },
};

export default nextConfig;
