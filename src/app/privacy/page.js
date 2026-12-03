'use client'

import { useState } from 'react'
import { ChevronDown, Shield } from 'lucide-react'

const sections = [
  {
    id: 'overview',
    title: 'Overview',
    content: `JustKnown ("we", "our", or "us") is an AP ECET preparation platform operated by Just For Knowing, Andhra Pradesh, India. This Privacy Policy explains how we collect, use, store, and protect your personal information when you use our website and services.

By creating an account or using JustKnown, you agree to the practices described in this policy. If you do not agree, please discontinue use immediately.

Last updated: June 10, 2026 · Effective from: June 10, 2026`,
  },
  {
    id: 'collect',
    title: 'Information We Collect',
    items: [
      { sub: 'Account Information', text: 'When you register, we collect your name, email address, and optionally your mobile number and college name. This is used to create and manage your JustKnown account.' },
      { sub: 'Payment Information', text: 'For paid plans, we store your expected payment amount, payment reference, and screenshot. Screenshots are stored in a private bucket, processed by automated amount recognition on our server, and reviewed only by the owner. OCR reads the amount only and does not prove that a payment reached our bank.' },
      { sub: 'Usage Data', text: 'We collect data about your interactions — tests attempted, scores, topics accessed, time spent, and streak counts. This helps us personalise your experience.' },
      { sub: 'Authentication Data', text: 'We use Firebase Authentication for logins. Firebase may collect IP addresses and device identifiers. We do not have direct access to your password — it is handled securely by Firebase.' },
      { sub: 'Communications', text: 'If you contact us via WhatsApp, Telegram, or email, we retain those messages to provide support and resolve disputes.' },
    ],
  },
  {
    id: 'use',
    title: 'How We Use Your Information',
    items: [
      { sub: 'Service Delivery', text: 'To provide access to mock tests, previous papers, notes, formula sheets, rank predictor, and all features included in your plan.' },
      { sub: 'Payment Verification', text: 'To compare payment screenshots with the expected amount and help the owner review UPI payments.' },
      { sub: 'Personalisation', text: 'To track your test history, display performance analytics, suggest weak topics, and generate rank predictions.' },
      { sub: 'Communication', text: 'To send account updates, plan expiry reminders, new content notifications, and support responses via WhatsApp or email.' },
      { sub: 'Platform Improvement', text: 'To analyse aggregate usage data, fix bugs, improve test quality, and develop new features.' },
      { sub: 'Legal Compliance', text: 'To comply with applicable laws and regulations in India and to protect our rights or the rights of our users.' },
    ],
  },
  {
    id: 'storage',
    title: 'Data Storage & Retention',
    content: `Your account data and test records are stored in our secure PostgreSQL database (hosted on NeonDB) and Firebase. Both providers maintain industry-standard security practices.

We retain your data as long as your account is active. If you request account deletion, we will delete your personal data within 30 days, except where required by law.

To prevent repeat free-trial claims, we retain an HMAC hash of your normalized email and an HMAC hash of your IP address in a trial-claim record after account deletion; raw email and IP addresses are not stored in that record.

Payment records are retained for financial and support needs. Payment screenshots are stored privately and deleted after 180 days for approved or revoked payments.`,
  },
  {
    id: 'sharing',
    title: 'Sharing of Information',
    content: `We do not sell, rent, or trade your personal information to any third party for marketing purposes.

We may share your data only in these limited circumstances:

— Service Providers: With Firebase (Google LLC) for authentication, NeonDB for database storage, and Supabase for private payment-proof storage, solely to operate the platform.
— Legal Requirements: If required by Indian law, court order, or government authority.
— Safety: To protect the safety, rights, or property of JustKnown, our users, or the public.
— Business Transfer: In the event of a merger or acquisition, with prior notice to you.

We do not share your data with any advertiser or third-party analytics company.`,
  },
  {
    id: 'cookies',
    title: 'Cookies & Local Storage',
    content: `JustKnown uses cookies and browser local storage to maintain your login session and remember preferences. We do not use third-party advertising cookies.

You may disable cookies through your browser settings, but doing so may affect your ability to stay logged in and use certain features.`,
  },
  {
    id: 'rights',
    title: 'Your Rights',
    items: [
      { sub: 'Access', text: 'You may request a copy of the personal data we hold about you at any time.' },
      { sub: 'Correction', text: 'You may update your profile information directly from your account settings.' },
      { sub: 'Deletion', text: 'You may request account deletion by contacting us. Test records and payment history may be retained per our policy.' },
      { sub: 'Portability', text: 'You may request an export of your test history and performance data in a readable format.' },
      { sub: 'Grievance', text: 'If you believe your data has been mishandled, write to us at our contact details below. We will respond within 15 business days.' },
    ],
  },
  {
    id: 'children',
    title: 'Students & Minors',
    content: `JustKnown is designed for students preparing for AP ECET, which may include individuals under 18. We are committed to responsible data handling for all users.

We do not collect sensitive personal information beyond what is necessary for account creation. If you are a minor, we encourage you to use the platform with parental awareness.

Parents or guardians who believe their child's data has been collected without consent may contact us to request review or deletion.`,
  },
  {
    id: 'security',
    title: 'Data Security',
    content: `We implement reasonable technical measures to protect your information from unauthorised access, alteration, or disclosure — including secure HTTPS connections, access-controlled databases, and role-based admin access.

No method of Internet transmission is 100% secure. You are responsible for maintaining the confidentiality of your account credentials.`,
  },
  {
    id: 'changes',
    title: 'Changes to This Policy',
    content: `We may update this Privacy Policy from time to time. When we make significant changes, we will notify you via a prominent notice on the platform or by email.

Your continued use of JustKnown after changes are posted constitutes your acceptance of the revised policy.`,
  },
  {
    id: 'contact',
    title: 'Contact Us',
    content: `For any questions about this Privacy Policy or your personal data:

Just For Knowing — JustKnown
Email: justforknowingjk@gmail.com
Location: Andhra Pradesh, India

We aim to respond within 15 business days.`,
  },
]

export default function PrivacyPolicy() {
  const [openId, setOpenId] = useState('overview')

  return (
    <div className="min-h-screen bg-navy-950 bg-grid">
      <div className="max-w-2xl mx-auto px-4 py-10 pb-20">

        {/* Page header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 bg-electric/10 border border-electric/20 rounded-full px-4 py-1.5 text-sm text-electric mb-5">
            <Shield className="w-3.5 h-3.5" />
            Legal Document
          </div>
          <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-white mb-3 leading-tight">
            Privacy <span className="text-gradient-electric">Policy</span>
          </h1>
          <p className="text-slate-500 text-sm">
            Last updated: June 10, 2026 &nbsp;·&nbsp; Just For Knowing, Andhra Pradesh
          </p>
        </div>

        {/* Intro card */}
        <div className="glass rounded-2xl p-5 border border-navy-700 mb-6">
          <p className="text-slate-400 text-sm leading-relaxed">
            We built JustKnown for AP ECET students. Your data helps us give you a better
            experience — nothing more. This policy explains exactly what we collect, why,
            and how we protect it.
          </p>
        </div>

        {/* Accordion sections */}
        <div className="flex flex-col gap-3">
          {sections.map((s, i) => {
            const isOpen = openId === s.id
            return (
              <div
                key={s.id}
                className={`glass rounded-2xl border transition-colors duration-200 overflow-hidden ${
                  isOpen ? 'border-electric/25' : 'border-navy-700 hover:border-navy-600'
                }`}
              >
                <button
                  onClick={() => setOpenId(isOpen ? '' : s.id)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className={`font-heading font-semibold text-sm sm:text-base transition-colors ${isOpen ? 'text-white' : 'text-slate-300'}`}>
                      {s.title}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180 text-electric' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 border-t border-navy-700/60 pt-4">
                    {s.content && (
                      <p className="text-slate-400 text-sm leading-relaxed whitespace-pre-line">
                        {s.content}
                      </p>
                    )}
                    {s.items && (
                      <div className="flex flex-col gap-3">
                        {s.items.map(item => (
                          <div key={item.sub} className="rounded-xl bg-navy-800/50 border border-navy-700/60 px-4 py-3">
                            <div className="text-electric text-[10px] font-bold uppercase tracking-widest mb-1">
                              {item.sub}
                            </div>
                            <p className="text-slate-400 text-sm leading-relaxed">{item.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer note */}
        <p className="text-center text-slate-600 text-xs mt-10">
          © 2026 Just For Knowing · JustKnown · Built by a student, for ECET students of Andhra Pradesh
        </p>
      </div>
    </div>
  )
}
