import content from '../content/services.json';

export const servicePages = content.pages;
export const servicePath = (slug: string) => `/services/${slug}`;
