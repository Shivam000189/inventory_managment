import { LegalPageLayout, type LegalSection } from './components/LegalPageLayout';

interface TermsConditionsPageProps {
  onSignIn?: () => void;
  onSignUp?: () => void;
}

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: 'acceptance-of-terms',
    title: 'Acceptance of Terms',
    paragraphs: [
      'By accessing or using StockRoom ("Service"), you agree to be bound by these Terms & Conditions. If you are using the Service on behalf of a business or organization, you represent that you have the authority to bind that entity to these terms.',
    ],
  },
  {
    id: 'accounts-and-workspaces',
    title: 'Accounts & Business Workspaces',
    paragraphs: [
      'To use StockRoom, you must maintain accurate account information and keep your login credentials confidential. You are responsible for all activity that occurs under your workspace and the permissions granted to your team members.',
    ],
    bullets: [
      'Notify us immediately if you suspect unauthorized access to your account.',
      'Do not share individual login credentials across multiple users; use role-based team accounts instead.',
    ],
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable Use',
    paragraphs: [
      'You agree to use StockRoom only for lawful business and inventory management purposes. You must not:',
    ],
    bullets: [
      'Attempt to probe, scan, or bypass security controls or access another business’s workspace data.',
      'Upload malicious code, automate abusive traffic, or interfere with service availability.',
      'Use the Service in violation of applicable local, state, national, or international laws.',
    ],
  },
  {
    id: 'subscriptions-and-billing',
    title: 'Subscriptions & Billing',
    paragraphs: [
      'Certain features and usage tiers may require a paid subscription. Pricing, included limits, and billing cycles are presented prior to purchase or workspace provisioning. Unless otherwise agreed in writing, subscriptions renew automatically at the end of each billing period until cancelled.',
    ],
  },
  {
    id: 'intellectual-property',
    title: 'Intellectual Property',
    paragraphs: [
      'All rights, title, and interest in the StockRoom software, interface, branding, and documentation remain the property of StockRoom and Aflix. You retain all rights to the inventory, customer, supplier, and financial data you enter into the platform.',
    ],
  },
  {
    id: 'service-availability-and-liability',
    title: 'Service Availability & Limitation of Liability',
    paragraphs: [
      'We strive to keep StockRoom available and reliable at all times, but uninterrupted access is not guaranteed during scheduled maintenance or unforeseen outages.',
      'To the maximum extent permitted by law, StockRoom is provided on an "as-is" and "as-available" basis, and we are not liable for indirect, incidental, or consequential damages arising from your use of the Service.',
    ],
  },
  {
    id: 'termination',
    title: 'Termination',
    paragraphs: [
      'You may stop using StockRoom and request workspace closure at any time. We reserve the right to suspend or terminate accounts that materially breach these Terms & Conditions or pose a security risk to the platform.',
    ],
  },
  {
    id: 'changes-to-terms',
    title: 'Changes to These Terms',
    paragraphs: [
      'We may revise these Terms & Conditions from time to time. Continued use of StockRoom after updated terms are posted constitutes your acceptance of the revised terms.',
    ],
  },
];

export default function TermsConditionsPage({ onSignIn, onSignUp }: TermsConditionsPageProps) {
  return (
    <LegalPageLayout
      badge="Legal"
      title="Terms & Conditions"
      subtitle="The terms governing your access to and use of the StockRoom inventory management platform."
      lastUpdated="December 2026"
      sections={TERMS_SECTIONS}
      onSignIn={onSignIn}
      onSignUp={onSignUp}
    />
  );
}
