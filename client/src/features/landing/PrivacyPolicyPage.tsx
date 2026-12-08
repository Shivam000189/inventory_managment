import { LegalPageLayout, type LegalSection } from './components/LegalPageLayout';

interface PrivacyPolicyPageProps {
  onSignIn?: () => void;
  onSignUp?: () => void;
}

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: 'information-we-collect',
    title: 'Information We Collect',
    paragraphs: [
      'StockRoom ("we", "our", or "us") collects information you provide directly when creating an account, setting up your business workspace, or contacting our support team.',
    ],
    bullets: [
      'Account and profile details such as your name, email address, phone number, and role within your organization.',
      'Business and operational records you enter into StockRoom, including product catalogs, SKU quantities, warehouse locations, supplier details, purchase orders, and customer invoices.',
      'Technical and usage data such as browser type, device metadata, IP address, and session logs needed to keep your workspace secure and reliable.',
    ],
  },
  {
    id: 'how-we-use-information',
    title: 'How We Use Your Information',
    paragraphs: [
      'We use the information we collect strictly to operate, maintain, and improve StockRoom for your business.',
    ],
    bullets: [
      'Provide real-time inventory tracking, low-stock alerts, order management, and reporting.',
      'Authenticate users, enforce role-based access controls, and protect accounts against unauthorized access.',
      'Respond to support requests, send essential service notifications, and resolve technical issues.',
      'Comply with applicable legal, tax, and regulatory obligations.',
    ],
  },
  {
    id: 'data-ownership-and-sharing',
    title: 'Data Ownership & Third-Party Sharing',
    paragraphs: [
      'You retain full ownership of all inventory, sales, and business data you upload or generate in StockRoom. We do not sell, rent, or trade your business data to third parties.',
      'We only share information with trusted infrastructure providers (such as cloud hosting and email delivery services) under strict confidentiality obligations, or when required by law.',
    ],
  },
  {
    id: 'data-security-and-retention',
    title: 'Data Security & Retention',
    paragraphs: [
      'We implement industry-standard safeguards including encrypted connections (HTTPS/TLS), hashed credentials, and workspace-level isolation to protect your business records.',
      'We retain your account and business data for as long as your workspace remains active or as needed to provide our services. You may request export or deletion of your workspace data at any time by contacting us.',
    ],
  },
  {
    id: 'cookies-and-sessions',
    title: 'Cookies & Session Storage',
    paragraphs: [
      'StockRoom uses essential session cookies and local storage solely to keep you signed in, preserve your theme and workspace preferences, and protect against cross-site request forgery.',
    ],
  },
  {
    id: 'your-rights',
    title: 'Your Rights & Choices',
    paragraphs: [
      'Depending on your jurisdiction, you have the right to access, correct, export, or request deletion of your personal information. Workspace administrators can manage team member access directly from the StockRoom settings panel, or reach out to info@aflix.co.in for assistance.',
    ],
  },
  {
    id: 'policy-updates',
    title: 'Updates to This Policy',
    paragraphs: [
      'We may update this Privacy Policy periodically to reflect product improvements or legal requirements. When we make material changes, we will update the "Last updated" date at the top of this page.',
    ],
  },
];

export default function PrivacyPolicyPage({ onSignIn, onSignUp }: PrivacyPolicyPageProps) {
  return (
    <LegalPageLayout
      badge="Legal"
      title="Privacy Policy"
      subtitle="How StockRoom collects, uses, and protects your account and business inventory data."
      lastUpdated="December 2026"
      sections={PRIVACY_SECTIONS}
      onSignIn={onSignIn}
      onSignUp={onSignUp}
    />
  );
}
