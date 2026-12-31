/** The public address of the site, for the links that leave it. */
const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL: onVercel } = process.env;
export const SITE = (SITE_URL || (onVercel ? `https://${onVercel}` : 'http://localhost:5190')).replace(/\/+$/, '');
