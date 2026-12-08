const siteUrlInput =
  process.env.NEXT_PUBLIC_SERVER_URL ||
  'https://model01.optimasit.com'

const SITE_URL = new URL(
  /^https?:\/\//i.test(siteUrlInput) ? siteUrlInput : `https://${siteUrlInput}`,
).origin

/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: SITE_URL,
  generateRobotsTxt: true,
  generateIndexSitemap: false,
  exclude: ['/*'],
  robotsTxtOptions: {
    policies: [
      {
        userAgent: '*',
        disallow: '/admin/*',
      },
    ],
    additionalSitemaps: [`${SITE_URL}/sitemap.xml`],
  },
}
