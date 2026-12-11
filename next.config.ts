import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering: every page reads the signed-in user, so nothing is pre-cached.
  cacheComponents: false,
  poweredByHeader: false,
  serverExternalPackages: ["mariadb", "bcryptjs", "nodemailer"],
  experimental: {
    serverActions: {
      // Allows file uploads through forms. Keep in sync with MAX_UPLOAD_MB.
      bodySizeLimit: "50mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
