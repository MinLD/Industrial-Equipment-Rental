import type { StaticImageData } from "next/image";

import constructionBanner from "../../public/banners/indurental-construction.webp";
import earthworksBanner from "../../public/banners/indurental-earthworks.webp";
import workshopBanner from "../../public/banners/indurental-workshop.webp";
import compactorBanner from "../../public/banners/indurental-compaction.webp";
import liftingBanner from "../../public/banners/indurental-lifting.webp";

export const HOME_BRANDS_PAGE_SIZE = 12;

export const HOME_PRODUCTS_PAGE_SIZE = 8;
export const HOME_PRODUCTS_STALE_TIME = 5 * 60 * 1000;
export const HOME_PRODUCT_IMAGE_SIZES =
  "(min-width: 1280px) 292px, (min-width: 1024px) calc(25vw - 28px), (min-width: 640px) calc(33.33vw - 24px), calc(80vw - 28px)";

export const HOME_PRODUCTS_FEED_PARAMS = {
  pageSize: 20,
} as const;

export const HOME_PRODUCTS_TABS = [
  { value: "recommended", label: "Dành cho bạn" },
  { value: "created_desc", label: "Mới nhất" },
] as const;

export type HomeProductsSort = (typeof HOME_PRODUCTS_TABS)[number]["value"];
export type HomeHeroAction = {
  href: string;
  label: string;
};

export type HomeHeroSlide = {
  cta: HomeHeroAction;
  id: string;
  imageSrc: StaticImageData;
  title: string;
};

export type HomePromoBanner = {
  href: string;
  id: string;
  imageSrc: StaticImageData;
  title: string;
};

export const HOME_HERO_SLIDES: HomeHeroSlide[] = [
  {
    id: "construction-equipment",
    imageSrc: constructionBanner,
    title: "Thuê thiết bị công trường",
    cta: { href: "/search", label: "Xem thiết bị cho thuê" },
  },
  {
    id: "earthworks",
    imageSrc: earthworksBanner,
    title: "Máy thi công nền",
    cta: { href: "/search?q=Kubota", label: "Tìm máy đào" },
  },
  {
    id: "workshop",
    imageSrc: workshopBanner,
    title: "Nguồn điện cho công trường",
    cta: { href: "/search?q=Denyo", label: "Tìm máy phát điện" },
  },
];

export const HOME_PROMO_BANNERS: HomePromoBanner[] = [
  {
    id: "compactor",
    imageSrc: compactorBanner,
    title: "Máy đầm nền",
    href: "/search?q=đầm",
  },
  {
    id: "lifting",
    imageSrc: liftingBanner,
    title: "Thiết bị nâng hạ",
    href: "/search?q=nâng",
  },
];
