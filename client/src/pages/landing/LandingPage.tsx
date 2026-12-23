import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import PublicFooter from '@/components/layout/PublicFooter';
import PublicNavbar from '@/components/layout/PublicNavbar';
import CTASection from './CTASection';
import FAQSection from './FAQSection';
import HeroSection from './HeroSection';
import HowItWorksSection from './HowItWorksSection';
import PricingSection from './PricingSection';
import ForArtistsAndLabelsSection from './ForArtistsAndLabelsSection';
import { useAppSelector } from '@/state/hooks';

export default function LandingPage() {

  // STATE
  const { token } = useAppSelector((state) => state.auth);

  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;

    const sectionId = decodeURIComponent(hash.replace('#', ''));
    const timer = window.setTimeout(() => {
      const section = document.getElementById(sectionId);
      if (!section) return;

      const navbarOffset = 72;
      const position =
        section.getBoundingClientRect().top + window.scrollY - navbarOffset;

      window.scrollTo({
        top: Math.max(position, 0),
        behavior: 'smooth',
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [hash]);

  if (token) {
    return <Navigate to="/dashboard" />;
  }

  return (
    <main className="min-h-screen bg-(--paper) text-(--ink) overflow-x-clip">
      <PublicNavbar variant="landing" />
      <HeroSection />
      <HowItWorksSection />
      <ForArtistsAndLabelsSection />
      <PricingSection />
      <FAQSection />
      <CTASection />
      <PublicFooter />
    </main>
  );
}
