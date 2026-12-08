import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MessageCircle,
  Users,
  Compass,
  Heart,
  Shield,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Send,
  Image,
  Smile,
  MapPin,
  Mic,
  FileText,
} from 'lucide-react';
import { useUIStore } from '../../store/uiStore';

interface Slide {
  icon: React.ReactNode;
  illustration: React.ReactNode;
  titleKey: string;
  descriptionKey: string;
  color: string;
  cta?: {
    labelKey: string;
    action: () => void;
  };
}

// Floating animation component for icons
function FloatingIcon({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <div
      className="animate-float"
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

// Decorative illustrations for each slide
function WelcomeIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      {/* Chat bubbles floating */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 shadow-lg shadow-brand-200 flex items-center justify-center">
            <MessageCircle className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-6 top-2">
        <FloatingIcon delay={200}>
          <div className="w-10 h-10 rounded-xl bg-brand-100 flex items-center justify-center">
            <Send className="w-5 h-5 text-brand-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute right-6 top-4">
        <FloatingIcon delay={400}>
          <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center">
            <Smile className="w-4 h-4 text-brand-400" />
          </div>
        </FloatingIcon>
      </div>
    </div>
  );
}

function ConversationIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-200 flex items-center justify-center">
            <Users className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-2 top-2">
        <FloatingIcon delay={150}>
          <div className="w-12 h-12 rounded-full bg-brand-100 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-400 to-brand-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute right-4 top-3">
        <FloatingIcon delay={300}>
          <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-400 to-purple-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute right-8 bottom-2">
        <FloatingIcon delay={450}>
          <div className="w-8 h-8 rounded-full bg-brand-50 flex items-center justify-center">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-brand-300 to-brand-400" />
          </div>
        </FloatingIcon>
      </div>
    </div>
  );
}

function DiscoverIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500 to-cyan-500 shadow-lg shadow-brand-200 flex items-center justify-center">
            <Compass className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-6 top-6">
        <FloatingIcon delay={200}>
          <div className="w-10 h-10 rounded-xl bg-cyan-100 flex items-center justify-center">
            <MapPin className="w-5 h-5 text-cyan-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute right-8 top-3">
        <FloatingIcon delay={350}>
          <div className="w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-brand-400" />
          </div>
        </FloatingIcon>
      </div>
    </div>
  );
}

function ConnectionIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-pink-500 to-brand-500 shadow-lg shadow-pink-200 flex items-center justify-center">
            <Heart className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-6 top-4">
        <FloatingIcon delay={180}>
          <div className="w-6 h-6 rounded-full bg-pink-200 animate-pulse" />
        </FloatingIcon>
      </div>
      <div className="absolute right-6 top-3">
        <FloatingIcon delay={280}>
          <div className="w-8 h-8 rounded-full bg-brand-100 animate-pulse" />
        </FloatingIcon>
      </div>
      <div className="absolute left-12 bottom-2">
        <FloatingIcon delay={400}>
          <div className="w-4 h-4 rounded-full bg-pink-100 animate-pulse" />
        </FloatingIcon>
      </div>
    </div>
  );
}

function SecurityIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 shadow-lg shadow-brand-300 flex items-center justify-center">
            <Shield className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      {/* Lock particles */}
      <div className="absolute left-6 top-4">
        <FloatingIcon delay={100}>
          <div className="w-3 h-3 rounded-full bg-brand-200" />
        </FloatingIcon>
      </div>
      <div className="absolute right-6 top-2">
        <FloatingIcon delay={250}>
          <div className="w-4 h-4 rounded-full bg-brand-300" />
        </FloatingIcon>
      </div>
      <div className="absolute right-10 bottom-4">
        <FloatingIcon delay={350}>
          <div className="w-2 h-2 rounded-full bg-brand-200" />
        </FloatingIcon>
      </div>
      <div className="absolute left-10 bottom-4">
        <FloatingIcon delay={450}>
          <div className="w-3 h-3 rounded-full bg-brand-100" />
        </FloatingIcon>
      </div>
    </div>
  );
}

function ExpressIllustration() {
  return (
    <div className="relative w-64 h-40 flex items-center justify-center">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-400 to-brand-500 shadow-lg shadow-amber-200 flex items-center justify-center">
            <Sparkles className="w-10 h-10 text-white" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-4 top-4">
        <FloatingIcon delay={100}>
          <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
            <Image className="w-5 h-5 text-amber-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute right-4 top-4">
        <FloatingIcon delay={250}>
          <div className="w-9 h-9 rounded-lg bg-brand-100 flex items-center justify-center">
            <Mic className="w-4 h-4 text-brand-500" />
          </div>
        </FloatingIcon>
      </div>
      <div className="absolute left-10 bottom-2">
        <FloatingIcon delay={350}>
          <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
            <FileText className="w-4 h-4 text-purple-500" />
          </div>
        </FloatingIcon>
      </div>
    </div>
  );
}

export function WelcomeCarousel() {
  const { t } = useTranslation();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [_slideDirection, setSlideDirection] = useState<'left' | 'right'>('right');
  const [isAnimating, setIsAnimating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleNewChatModal = useUIStore((state) => state.toggleNewChatModal);
  const toggleFindChannelsModal = useUIStore((state) => state.toggleFindChannelsModal);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);

  const slides: Slide[] = [
    {
      icon: <MessageCircle className="w-10 h-10 text-white" />,
      illustration: <WelcomeIllustration />,
      titleKey: 'welcome.slide1.title',
      descriptionKey: 'welcome.slide1.description',
      color: 'from-brand-500 to-brand-600',
    },
    {
      icon: <Users className="w-10 h-10 text-white" />,
      illustration: <ConversationIllustration />,
      titleKey: 'welcome.slide2.title',
      descriptionKey: 'welcome.slide2.description',
      color: 'from-brand-500 to-brand-700',
      cta: {
        labelKey: 'welcome.slide2.cta',
        action: toggleNewChatModal,
      },
    },
    {
      icon: <Compass className="w-10 h-10 text-white" />,
      illustration: <DiscoverIllustration />,
      titleKey: 'welcome.slide3.title',
      descriptionKey: 'welcome.slide3.description',
      color: 'from-brand-500 to-cyan-500',
      cta: {
        labelKey: 'welcome.slide3.cta',
        action: toggleFindChannelsModal,
      },
    },
    {
      icon: <Heart className="w-10 h-10 text-white" />,
      illustration: <ConnectionIllustration />,
      titleKey: 'welcome.slide4.title',
      descriptionKey: 'welcome.slide4.description',
      color: 'from-pink-500 to-brand-500',
      cta: {
        labelKey: 'welcome.slide4.cta',
        action: () => setActiveNavTab('contacts'),
      },
    },
    {
      icon: <Shield className="w-10 h-10 text-white" />,
      illustration: <SecurityIllustration />,
      titleKey: 'welcome.slide5.title',
      descriptionKey: 'welcome.slide5.description',
      color: 'from-brand-600 to-brand-700',
    },
    {
      icon: <Sparkles className="w-10 h-10 text-white" />,
      illustration: <ExpressIllustration />,
      titleKey: 'welcome.slide6.title',
      descriptionKey: 'welcome.slide6.description',
      color: 'from-amber-400 to-brand-500',
    },
  ];

  const goToSlide = useCallback((index: number) => {
    if (isAnimating || index === currentSlide) return;
    setSlideDirection(index > currentSlide ? 'right' : 'left');
    setIsAnimating(true);
    setCurrentSlide(index);
    setTimeout(() => setIsAnimating(false), 500);
  }, [currentSlide, isAnimating]);

  const goToPrevious = useCallback(() => {
    if (isAnimating) return;
    setSlideDirection('left');
    setIsAnimating(true);
    setCurrentSlide((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
    setTimeout(() => setIsAnimating(false), 500);
  }, [slides.length, isAnimating]);

  const goToNext = useCallback(() => {
    if (isAnimating) return;
    setSlideDirection('right');
    setIsAnimating(true);
    setCurrentSlide((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
    setTimeout(() => setIsAnimating(false), 500);
  }, [slides.length, isAnimating]);

  // Auto-rotate every 6 seconds
  useEffect(() => {
    if (isPaused) return;

    const interval = setInterval(() => {
      goToNext();
    }, 6000);

    return () => clearInterval(interval);
  }, [isPaused, goToNext]);

  return (
    <div
      className="flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 p-8 overflow-hidden"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="max-w-lg w-full text-center relative">
        {/* Slides Container */}
        <div
          ref={containerRef}
          className="relative overflow-hidden"
        >
          <div
            className="flex transition-transform duration-500 ease-in-out"
            style={{
              transform: `translateX(-${currentSlide * 100}%)`,
            }}
          >
            {slides.map((slide, index) => (
              <div
                key={index}
                className="w-full flex-shrink-0 px-4"
              >
                <div
                  className={`min-h-[340px] flex flex-col items-center justify-center pb-4 transition-opacity duration-500 ease-in-out ${
                    index === currentSlide ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  {/* Illustration */}
                  <div className="mb-6">
                    {slide.illustration}
                  </div>

                  {/* Title */}
                  <h2 className="text-2xl font-bold text-gray-800 mb-3">
                    {t(slide.titleKey)}
                  </h2>

                  {/* Description */}
                  <p className="text-gray-600 mb-6 leading-relaxed max-w-md">
                    {t(slide.descriptionKey)}
                  </p>

                  {/* CTA Button */}
                  {slide.cta && (
                    <button
                      onClick={slide.cta.action}
                      className="px-6 py-2.5 bg-brand-600 text-white rounded-full font-medium shadow-md hover:shadow-lg hover:bg-brand-700 transition-colors duration-150"
                    >
                      {t(slide.cta.labelKey)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-center gap-4 mt-8">
          {/* Previous Arrow */}
          <button
            onClick={goToPrevious}
            disabled={isAnimating}
            className="p-2.5 rounded-full bg-white shadow-md hover:shadow-lg transition-all text-gray-500 hover:text-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-x-0.5"
            aria-label={t('common.previous')}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Dot Indicators */}
          <div className="flex items-center gap-2">
            {slides.map((_, index) => (
              <button
                key={index}
                onClick={() => goToSlide(index)}
                disabled={isAnimating}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  index === currentSlide
                    ? 'bg-gradient-to-r from-brand-500 to-brand-600 w-8 shadow-sm'
                    : 'bg-gray-300 hover:bg-gray-400 w-2.5'
                }`}
                aria-label={t('welcome.goToSlide', { number: index + 1 })}
              />
            ))}
          </div>

          {/* Next Arrow */}
          <button
            onClick={goToNext}
            disabled={isAnimating}
            className="p-2.5 rounded-full bg-white shadow-md hover:shadow-lg transition-all text-gray-500 hover:text-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transform hover:translate-x-0.5"
            aria-label={t('common.next')}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Decorative background elements */}
        <div className="absolute -top-20 -left-20 w-40 h-40 bg-brand-100 rounded-full opacity-50 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-40 h-40 bg-sky-100 rounded-full opacity-50 blur-3xl pointer-events-none" />
      </div>
    </div>
  );
}
