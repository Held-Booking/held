export const HERO_LINE_MAX = 80;
export const ABOUT_MAX = 1200;
export const EXPECT_MAX = 1200;
export const CANCEL_POLICY_MAX = 1200;
export const QUOTE_MAX = 280;
export const ATTRIBUTION_MAX = 80;
export const QUOTE_DETAIL_MAX = 80;
export const FAQ_Q_MAX = 120;
export const FAQ_A_MAX = 400;
export const MAX_QUOTES = 8;
export const MAX_FAQS = 12;
export const MAX_PORTFOLIO = 12;

export type StorefrontQuote = {
  id?: string;
  quote: string;
  attribution: string;
  detail: string;
};

export type StorefrontFaq = {
  id?: string;
  q: string;
  a: string;
};

export type StorefrontPortfolio = {
  id?: string;
  imageUrl: string;
  caption: string;
};

export type StorefrontVisitReview = {
  rating: number;
  body: string;
  attribution: string;
};

export type Storefront = {
  heroLine: string;
  about: string;
  expectBody: string;
  cancelPolicy: string;
  quotes: StorefrontQuote[];
  faqs: StorefrontFaq[];
  portfolio: StorefrontPortfolio[];
  visitReviews: StorefrontVisitReview[];
};

export const EMPTY_STOREFRONT: Storefront = {
  heroLine: "",
  about: "",
  expectBody: "",
  cancelPolicy: "",
  quotes: [],
  faqs: [],
  portfolio: [],
  visitReviews: [],
};

export function hasStorefrontBody(storefront: Storefront) {
  return Boolean(
    storefront.about.trim() ||
      storefront.expectBody.trim() ||
      storefront.cancelPolicy.trim() ||
      storefront.quotes.length > 0 ||
      storefront.faqs.length > 0 ||
      storefront.portfolio.length > 0 ||
      storefront.visitReviews.length > 0,
  );
}
