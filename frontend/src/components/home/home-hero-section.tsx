import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";

import type { HomeHeroSlide, HomePromoBanner } from "@/config/homepage";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

export type HomeHeroSectionProps = {
  promotions: HomePromoBanner[];
  slides: HomeHeroSlide[];
};

export async function HomeHeroSection({ promotions, slides }: HomeHeroSectionProps) {
  const t = await getTranslations("home.hero");

  return (
    <section
      aria-label={t("ariaLabel")}
      className="grid items-start gap-3 lg:grid-cols-[minmax(0,2.1fr)_minmax(280px,1fr)]"
    >
      <Carousel
        className="min-w-0 overflow-hidden rounded border border-border bg-background shadow-sm"
        opts={{
          align: "start",
          loop: true,
        }}
      >
        <CarouselContent>
          {slides.map((slide) => {
            const slideTitleKey = `slides.${slide.id}.title`;
            const slideCtaKey = `slides.${slide.id}.ctaLabel`;
            const title = t.has(slideTitleKey) ? t(slideTitleKey) : slide.title;
            const ctaLabel = t.has(slideCtaKey) ? t(slideCtaKey) : slide.cta.label;
            return (
              <CarouselItem key={slide.id}>
                <Link
                  aria-label={ctaLabel}
                  className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  href={slide.cta.href}
                >
                  <Image
                    alt={title}
                    className="h-auto w-full object-contain"
                    priority={slide.id === slides[0]?.id}
                    sizes="(min-width: 1280px) 816px, (min-width: 1024px) 68vw, (min-width: 768px) calc(100vw - 48px), calc(100vw - 32px)"
                    src={slide.imageSrc}
                  />
                </Link>
              </CarouselItem>
            );
          })}
        </CarouselContent>

        <CarouselPrevious aria-label={t("previousBanner")} className="left-3 hidden sm:inline-flex" />
        <CarouselNext aria-label={t("nextBanner")} className="right-3 hidden sm:inline-flex" />
      </Carousel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        {promotions.map((promotion) => {
          const promoTitleKey = `promotions.${promotion.id}.title`;
          const title = t.has(promoTitleKey) ? t(promoTitleKey) : promotion.title;
          return (
            <Link
              aria-label={title}
              className="block overflow-hidden rounded border border-border bg-background shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href="/search"
              key={promotion.id}
            >
              <Image
                alt={title}
                className="h-auto w-full object-contain"
                sizes="(min-width: 1280px) 389px, (min-width: 1024px) 32vw, (min-width: 640px) 50vw, 100vw"
                src={promotion.imageSrc}
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
