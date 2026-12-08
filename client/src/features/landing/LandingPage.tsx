import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { TrustedLogos } from './components/TrustedLogos';
import { FeaturesSection } from './components/FeaturesSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { PricingSection } from './components/PricingSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { CtaBanner } from './components/CtaBanner';
import { Footer } from './components/Footer';
import './landing.css';

interface LandingPageProps {
  onSignIn?: () => void;
  onSignUp?: () => void;
}

export default function LandingPage({ onSignIn, onSignUp }: LandingPageProps) {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash]);

  const handleGetStarted = () => {
    if (onSignUp) {
      onSignUp();
    } else if (onSignIn) {
      onSignIn();
    }
  };

  return (
    <div className="paylance-landing min-h-screen bg-white text-[#0B0F1A] font-sans">
      <Navbar onOpenGetStarted={handleGetStarted} onSignIn={onSignIn} />
      <main>
        <HeroSection onOpenGetStarted={handleGetStarted} />
        <TrustedLogos />
        <FeaturesSection />
        <HowItWorksSection />
        <PricingSection onSelectPlan={() => handleGetStarted()} />
        <TestimonialsSection />
        <CtaBanner onOpenGetStarted={handleGetStarted} />
      </main>
      <Footer onOpenGetStarted={handleGetStarted} />
    </div>
  );
}
