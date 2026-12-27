// Title, canonical link and share tags for a page, so each page only states
// what is its own. path is the page's public path, e.g. '/costs.html'.
export const SITE = 'https://winterlight.alexander-df0.workers.dev';
export const SHARE_IMAGE = `${SITE}/og-image.jpg`;
const SHARE_IMAGE_ALT =
  '3D model of a house with a wireframe Christmas tree, a peace sign, Christmas circles and HAPPY HOLIDAYS letters lit up';

export function usePageMeta({
  path,
  title,
  description,
  share = description,
  shareTitle = title,
  noindex = false,
  bodyClass,
  head = {},
}) {
  const url = `${SITE}${path}`;
  useHead({
    title,
    link: [{ rel: 'canonical', href: url }],
    ...(bodyClass ? { bodyAttrs: { class: bodyClass } } : {}),
    ...head,
  });
  useSeoMeta({
    ...(noindex ? { robots: 'noindex' } : {}),
    description,
    ogType: 'website',
    ogSiteName: 'Winterlight',
    ogLocale: 'en_GB',
    ogTitle: shareTitle,
    ogDescription: share,
    ogUrl: url,
    ogImage: SHARE_IMAGE,
    ogImageType: 'image/jpeg',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: SHARE_IMAGE_ALT,
    twitterCard: 'summary_large_image',
    twitterTitle: shareTitle,
    twitterDescription: share,
    twitterImage: SHARE_IMAGE,
  });
}
