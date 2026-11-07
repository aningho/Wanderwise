import type { MetadataRoute } from "next";

const BASE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://wanderwise-q2pe.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/planner`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE_URL}/explore`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/safety`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/about`, changeFrequency: "yearly", priority: 0.4 },
  ];
}
