import { ArrowRight } from "lucide-react";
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
                  className="group relative flex aspect-[2.6] min-h-52 items-center overflow-hidden bg-navy px-5 text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-12"
                  href={slide.cta.href}
                >
                  <Image
                    alt=""
                    className="object-cover object-right"
                    fill
                    preload={slide.id === slides[0]?.id}
                    sizes="(min-width: 1280px) 816px, (min-width: 1024px) 68vw, (min-width: 768px) calc(100vw - 48px), calc(100vw - 32px)"
                    src={slide.imageSrc}
                  />
                  <span aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-[#101b26] via-[#101b26]/65 to-transparent" />
                  <div className="relative flex max-w-[70%] flex-col items-start gap-3 sm:max-w-[58%] sm:gap-5">
                    <h2 className="text-pretty text-2xl leading-tight font-bold sm:text-3xl xl:text-5xl">{title}</h2>
                    <span className="inline-flex items-center gap-2 rounded bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground group-hover:bg-primary-hover sm:text-sm">
                      {ctaLabel}
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </span>
                  </div>
                </Link>
              </CarouselItem>
            );
          })}
        </CarouselContent>

        <CarouselPrevious aria-label={t("previousBanner")} className="left-3 hidden sm:inline-flex" />
        <CarouselNext aria-label={t("nextBanner")} className="right-3 hidden sm:inline-flex" />
      </Carousel>

      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-1">
        {promotions.map((promotion) => {
          const promoTitleKey = `promotions.${promotion.id}.title`;
          const title = t.has(promoTitleKey) ? t(promoTitleKey) : promotion.title;
          return (
            <Link
              aria-label={title}
              className="group relative flex min-h-24 items-end overflow-hidden rounded border border-border bg-navy p-3 text-white shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:aspect-[2.57] lg:px-5 lg:py-4"
              href={promotion.href}
              key={promotion.id}
            >
              <Image
                alt=""
                className="object-cover object-right"
                fill
                sizes="(min-width: 1280px) 389px, (min-width: 1024px) 32vw, 50vw"
                src={promotion.imageSrc}
              />
              <span aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-[#101b26]/95 via-[#101b26]/60 to-transparent" />
              <span className="relative flex max-w-[78%] items-center gap-2 text-sm font-bold lg:text-lg">
                {title}
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-[var(--primary)] group-hover:translate-x-1 motion-safe:transition-transform" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
