import { Helmet } from "react-helmet-async";

export const SITE_ORIGIN = "https://www.hachion.co";

// Builds a canonical URL from a path, always against the preferred
// www + https origin, lowercased and without a query string, fragment,
// or trailing slash — so mixed-case/param-polluted requests to the same
// page all collapse onto one signal instead of self-referencing whatever
// was actually typed/linked.
export const buildCanonicalUrl = (path = "/") => {
  const clean = String(path).split("?")[0].split("#")[0].toLowerCase();
  const normalized = clean.startsWith("/") ? clean : `/${clean}`;
  if (normalized === "/") return `${SITE_ORIGIN}/`;
  return `${SITE_ORIGIN}${normalized.replace(/\/+$/, "")}`;
};

// Drop-in <link rel="canonical"> for any page's <Helmet>.
// Usage: <Canonical path={`/blogs/${category_name}/${title}`} />
const Canonical = ({ path }) => (
  <Helmet>
    <link rel="canonical" href={buildCanonicalUrl(path)} />
  </Helmet>
);

export default Canonical;
