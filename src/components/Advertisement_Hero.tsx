
import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { getCache, setCache, CACHE_KEYS } from '../lib/cache';
import api from '../lib/axios';

interface Slide {
  id: string;
  image: string;
  content?: string;
  created_at: string;
  enable: boolean;
}

interface Ad {
  enable: boolean;
}

function filterEnabledSlides(items: Slide[]): Slide[] {
  return items.filter((ad: Ad) => ad.enable);
}

function preloadImages(urls: string[]): Promise<void> {
  if (urls.length === 0) return Promise.resolve();
  return Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new window.Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  ).then(() => undefined);
}

const SlidingHero = () => {
  const [slides, setSlides] = useState<Slide[]>(() => {
    const cached = getCache<Slide[]>(CACHE_KEYS.ADVERTISEMENTS);
    return cached?.length ? filterEnabledSlides(cached) : [];
  });
  const [currentSlide, setCurrentSlide] = useState(0);
  const [fetching, setFetching] = useState(() => {
    const cached = getCache<Slide[]>(CACHE_KEYS.ADVERTISEMENTS);
    return !(cached && filterEnabledSlides(cached).length > 0);
  });
  const [imagesReady, setImagesReady] = useState(false);

  useEffect(() => {
    const loadAds = async () => {
      const cached = getCache<Slide[]>(CACHE_KEYS.ADVERTISEMENTS);
      if (cached && cached.length > 0) {
        const enabled = filterEnabledSlides(cached);
        if (enabled.length > 0) {
          setSlides(enabled);
          setFetching(false);
          return;
        }
      }

      try {
        const response = await api.get('/blaffa/advertisement');
        const data = response.data;
        const results = Array.isArray(data) ? data : data?.results || [];
        setCache(CACHE_KEYS.ADVERTISEMENTS, results);
        setSlides(filterEnabledSlides(results));
      } catch (err: unknown) {
        console.error('Error fetching advertisements:', err);
        setSlides([]);
      } finally {
        setFetching(false);
      }
    };

    loadAds();
  }, []);

  useEffect(() => {
    if (slides.length === 0) {
      setImagesReady(false);
      return;
    }

    let cancelled = false;
    setImagesReady(false);

    preloadImages(slides.map((slide) => slide.image)).then(() => {
      if (!cancelled) setImagesReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [slides]);

  useEffect(() => {
    if (slides.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 5000);

    return () => clearInterval(interval);
  }, [slides.length]);

  const showPlaceholder = fetching || (slides.length > 0 && !imagesReady);

  if (!showPlaceholder && slides.length === 0) {
    return null;
  }

  if (showPlaceholder) {
    return (
      <div className="relative w-full aspect-[16/8] overflow-hidden rounded-[22px] skeleton-shimmer" />
    );
  }

  return (
    <div className="relative w-full aspect-[16/8] overflow-hidden rounded-[22px] bg-[var(--soft-muted)] shadow-[var(--soft-shadow)]">
      <div
        className="flex h-full transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `translateX(-${currentSlide * 100}%)` }}
      >
        {slides.map((slide: Slide, index: number) => (
          <div key={slide.id} className="relative h-full w-full flex-shrink-0">
            <Image
              src={slide.image}
              alt={slide.content || `Slide ${index + 1}`}
              fill
              className="object-cover"
              sizes="100vw"
              priority={index === 0}
            />
            {slide.content ? (
              <>
                <div className="absolute inset-0 bg-black/30" />
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <p className="text-lg font-semibold leading-snug text-white drop-shadow">{slide.content}</p>
                </div>
              </>
            ) : null}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/25 px-2 py-1 backdrop-blur-sm">
          {slides.map((s: Slide, i: number) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Publicité ${i + 1}`}
              onClick={() => setCurrentSlide(i)}
              className={`h-1.5 rounded-full bg-white transition-all duration-500 ${i === currentSlide ? 'w-5 opacity-100' : 'w-1.5 opacity-60'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default SlidingHero;
