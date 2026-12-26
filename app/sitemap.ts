import type { MetadataRoute } from "next";

import { SITE_URL } from "@/components/docs/site";

import { componentSlugs } from "./docs/content";

/**
 * The home page and every docs page. The /examples pages are left out: the
 * browser tests use them, and they ask search engines not to list them.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL },
    ...componentSlugs.map((slug) => ({ url: `${SITE_URL}/docs/${slug}` })),
  ];
}
