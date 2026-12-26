import type { MetadataRoute } from "next";

import { SITE_URL } from "@/components/docs/site";

// /examples isn't blocked here: a crawler has to read those pages to see that
// they ask not to be listed.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
