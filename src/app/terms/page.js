'use client'

import { useState } from 'react'
import { ChevronDown, FileText } from 'lucide-react'

const sections = [
  {
    id: 'acceptance',
    title: 'Acceptance of Terms',
    content: `By accessing or using JustKnown ("Platform"), you agree to be legally bound by these Terms and Conditions ("Terms"). These Terms govern your use of all services, features, and content provided by Just For Knowing.

If you do not agree to these Terms, you must not access or use the Platform. By continuing to use JustKnown, you confirm that you have read and agree to be bound by these Terms and our Privacy Policy.

We reserve the right to update these Terms at any time. Continued use after changes are posted constitutes acceptance.`,
  },
  {
    id: 'eligibility',
    title: 'Eligibility & Accounts',
    items: [
      { sub: 'Who May Use', text: 'JustKnown is intended for students preparing for the Andhra Pradesh Engineering Common Entrance Test (AP ECET). If you are a minor, you must have parental or guardian awareness before using paid services.' },
      { sub: 'Account Registration', text: 'You must provide accurate and complete information during registration. You are responsible for maintaining the confidentiality of your login credentials and all activity under your account.' },
      { sub: 'One Account Per User', text: 'Each individual is permitted one account. Creating multiple accounts to circumvent plan restrictions is strictly prohibited and will result in immediate suspension of all associated accounts.' },
      { sub: 'Account Security', text: 'Notify us immediately if you suspect unauthorised access to your account. We are not liable for losses resulting from unauthorised use due to your failure to keep credentials secure.' },
    ],
  },
  {
    id: 'plans',
    title: 'Subscription Plans & Access',
    items: [
      { sub: 'Free Plan', text: 'The Free Plan provides access to a limited set of features including select tests and basic content. No payment required. Free plan features may be modified at our discretion.' },
      { sub: 'Paid Plans', text: 'Paid plans unlock additional features. Features per plan are described on the pricing page and may change with notice.' },
      { sub: 'Plan Activation', text: 'Plus access is activated after a valid payment screenshot is stored. Payment proofs are reviewed by the owner, who may revoke access if the payment did not arrive.' },
      { sub: 'Plan Validity', text: 'Plus is a one-time payment with lifetime access unless the payment is revoked after review. Plans are non-transferable and linked to a single registered account.' },
    ],
  },
  {
    id: 'payments',
    title: 'Payments & Billing',
    items: [
      { sub: 'Payment Method', text: 'Payments are accepted via UPI (Unified Payments Interface). You must submit a screenshot of the successful payment through the platform. Automated amount recognition does not confirm that funds reached our bank; the owner performs that review.' },
      { sub: 'Pricing', text: 'All prices are in Indian Rupees (INR). We reserve the right to change pricing at any time, but changes will not affect already-activated subscriptions.' },
      { sub: 'Failed Payments', text: 'If your payment was deducted but access was not activated, contact us with your registered email and payment reference within 7 days. We will review genuine cases within 5 business days.' },
      { sub: 'Payment Fraud', text: 'Submitting false or tampered payment screenshots or other payment fraud may result in revocation of the Plus access granted by that payment and may be reported to appropriate authorities.' },
    ],
  },
  {
    id: 'refunds',
    title: 'Refund Policy',
    content: `Due to the digital nature of our content, all payments are generally non-refundable once a plan has been activated.

Refunds may be considered only in these circumstances:
— You were charged but the plan was never activated despite correct payment details.
— A duplicate payment was made for the same plan in the same billing period.
— A technical error on our end resulted in an incorrect charge.

Refund requests must be raised within 7 days of the payment date. Contact us with your registered email, payment reference, and a description of the issue. Approved refunds will be processed within 7–10 business days.

We do not offer refunds for dissatisfaction with content, change of mind, or if a significant portion of the plan period has been used.`,
  },
  {
    id: 'content',
    title: 'Content & Intellectual Property',
    items: [
      { sub: 'Our Content', text: 'All content on JustKnown — including tests, questions, solutions, notes, formula sheets, cheat sheets, and design — is the intellectual property of Just For Knowing and protected under applicable copyright laws.' },
      { sub: 'No Reproduction', text: 'You may not copy, reproduce, distribute, sell, publicly share screenshots, or create derivative works from any JustKnown content without our prior written permission. Sharing paid content with non-subscribers is a violation of these Terms.' },
      { sub: 'Affiliation Disclaimer', text: 'JustKnown is an independent preparation platform. We are not affiliated with, endorsed by, or connected to APSCHE, the AP ECET examination authority, or any government body.' },
      { sub: 'User Feedback', text: 'If you submit feedback or suggestions, you grant us a non-exclusive, royalty-free licence to use such content to improve our services.' },
    ],
  },
  {
    id: 'conduct',
    title: 'Acceptable Use',
    content: `You agree to use JustKnown only for lawful, personal educational purposes. The following are strictly prohibited:

— Sharing your login credentials or allowing others to access your account.
— Accessing features beyond your subscribed plan through technical exploits.
— Scraping, crawling, or using automated tools to extract questions or data from the platform.
— Uploading or transmitting any malicious code, spam, or harmful content.
— Impersonating another user, JustKnown staff, or any other entity.
— Using the platform to facilitate exam fraud or any activity that violates AP ECET examination rules.
— Attempting to reverse-engineer or tamper with any part of the platform's code or infrastructure.

Violation may result in immediate account suspension or permanent ban without refund.`,
  },
  {
    id: 'disclaimers',
    title: 'Disclaimers',
    items: [
      { sub: 'Content Accuracy', text: 'While we strive for accuracy in all questions, solutions, and study materials, we do not guarantee error-free content. Always cross-verify with official ECET syllabi and textbooks.' },
      { sub: 'Rank Predictor', text: 'The rank predictor provides estimates based on historical data and your platform performance. It is not an official or guaranteed prediction. Do not make important academic decisions solely based on its output.' },
      { sub: 'Service Availability', text: 'We aim for high platform uptime but do not guarantee uninterrupted access. Scheduled maintenance or technical issues may cause temporary unavailability.' },
      { sub: 'Exam Outcomes', text: "JustKnown does not guarantee any specific examination result or rank improvement. Our platform is a study aid — actual results depend on the individual student's effort and performance." },
    ],
  },
  {
    id: 'liability',
    title: 'Limitation of Liability',
    content: `To the maximum extent permitted by applicable law, Just For Knowing, its founders, team members, and affiliates shall not be liable for:

— Any indirect, incidental, or consequential damages arising from your use of the platform.
— Loss of data, revenue, or opportunity from platform downtime or content inaccuracies.
— Actions taken based on information, predictions, or tools on the platform.
— Damages arising from unauthorised access to your account due to your own negligence.

Our total liability to you shall not exceed the amount you paid for your current active plan in the 30 days preceding the claim.`,
  },
  {
    id: 'termination',
    title: 'Termination',
    content: `We reserve the right to suspend or permanently terminate your account at any time for violation of these Terms, fraudulent activity, or any conduct harmful to the platform or its users.

On termination, your access to all features — including premium content — will be revoked. Unused plan periods will not be refunded in cases of termination due to policy violations.

You may delete your account at any time by contacting us. Personal data will be handled as described in our Privacy Policy.`,
  },
  {
    id: 'governing',
    title: 'Governing Law',
    content: `These Terms are governed by and construed in accordance with the laws of India. Any disputes arising out of these Terms shall be subject to the exclusive jurisdiction of the courts located in Andhra Pradesh, India.

If any provision of these Terms is found unenforceable under applicable law, the remaining provisions shall continue in full force and effect.`,
  },
  {
    id: 'contact',
    title: 'Contact Us',
    content: `For questions about these Terms, to report a violation, or to submit a grievance:

Just For Knowing — JustKnown
Email: justforknowingjk@gmail.com
Location: Andhra Pradesh, India

We aim to respond within 5–10 business days.`,
  },
]

export default function TermsPage() {
  const [openId, setOpenId] = useState('acceptance')

  return (
    <div className="min-h-screen bg-navy-950 bg-grid">
      <div className="max-w-2xl mx-auto px-4 py-10 pb-20">

        {/* Page header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 bg-electric/10 border border-electric/20 rounded-full px-4 py-1.5 text-sm text-electric mb-5">
            <FileText className="w-3.5 h-3.5" />
            Legal Document
          </div>
          <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-white mb-3 leading-tight">
            Terms &amp; <span className="text-gradient-electric">Conditions</span>
          </h1>
          <p className="text-slate-500 text-sm">
            Last updated: June 10, 2026 &nbsp;·&nbsp; Just For Knowing, Andhra Pradesh
          </p>
        </div>

        {/* Intro card */}
        <div className="glass rounded-2xl p-5 border border-navy-700 mb-6">
          <p className="text-slate-400 text-sm leading-relaxed">
            These Terms govern your use of JustKnown. By using the platform you agree
            to these rules. Please read them — they are straightforward and written to
            be clear, not confusing.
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
