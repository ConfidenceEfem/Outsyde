import type { ReactNode } from 'react';
import { Link } from 'react-router';

/*
 * DRAFT in plain language, written to match what the app really does today.
 * Have a Nigerian lawyer review it before launch, and update it whenever the
 * app starts collecting something new (analytics, accounts, payments).
 */
const LAST_UPDATED = 'December 2026';

function ContactLine() {
  const email = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim();
  return email ? (
    <a href={`mailto:${email}`} className="font-semibold text-danfo underline underline-offset-4">
      {email}
    </a>
  ) : (
    <span>the contact address we are adding to this site</span>
  );
}

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <header className="border-b border-t-[3px] border-b-line border-t-danfo bg-night">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <Link to="/" className="font-display text-2xl leading-none text-chalk">
            Out<span className="text-danfo">Syde</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8">
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LAST_UPDATED}</p>
        <div className="mt-8 flex flex-col gap-6 text-[15px] leading-relaxed text-chalk/90">{children}</div>
        <nav aria-label="Legal" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm font-semibold">
          <Link to="/" className="underline underline-offset-4">
            Back to events
          </Link>
          <Link to="/privacy" className="underline underline-offset-4">
            Privacy Policy
          </Link>
          <Link to="/terms" className="underline underline-offset-4">
            Terms of use
          </Link>
        </nav>
      </main>
    </div>
  );
}

const H2 = ({ children }: { children: ReactNode }) => <h2 className="font-display text-xl text-chalk">{children}</h2>;

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>
        OutSyde helps people find events across Nigeria. This page explains what information we collect, why, and the
        choices you have.
      </p>

      <section className="flex flex-col gap-2">
        <H2>What we collect</H2>
        <ul className="list-disc pl-5">
          <li>
            <strong>If you submit an event:</strong> the event details you type, and your email address. If we approve the
            event, its details are shown on the site. <strong>Your email address is never shown.</strong>
          </li>
          <li>
            <strong>For our team accounts:</strong> an email address, a scrambled (hashed) version of the password, and when
            the account signed in.
          </li>
          <li>
            <strong>Technical records:</strong> our servers note the internet address (IP address) and the requests made to
            them. We use this to keep the site secure and to fix problems.
          </li>
        </ul>
        <p>
          You do not need an account to browse events. We do not use advertising or tracking cookies. We only use a
          sign-in cookie for our own team.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Why we use it</H2>
        <p>
          To list your event, to contact you if we have a question about it, and to protect the site from abuse. You agree to
          this when you tick the box on the submission form.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Who else handles it</H2>
        <p>
          We use hosting companies to run the website, the server and the database. They handle information on our behalf
          and only to provide that service. We do not sell your information.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>How long we keep it</H2>
        <p>
          We keep your email address for as long as we need it to run your listing and answer questions. You can ask us to
          delete it at any time.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Your choices</H2>
        <p>
          You can ask us for a copy of the information we hold about you, ask us to correct or delete it, or take back your
          consent. You can also complain to the Nigeria Data Protection Commission. To contact us, write to <ContactLine />.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Keeping it safe</H2>
        <p>
          Connections to the site are encrypted. Passwords are stored in scrambled form, and only authorised team members can
          see submitted email addresses.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Changes</H2>
        <p>If we change how we use information, we will update this page and the date at the top.</p>
      </section>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms of use">
      <p>By using OutSyde you agree to these terms. They are written to be read, so please do.</p>

      <section className="flex flex-col gap-2">
        <H2>What OutSyde is</H2>
        <p>
          OutSyde lists events run by other people. We do not sell tickets. When you choose to buy, you buy from the ticket
          seller linked on the event, under their terms.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Event details can change</H2>
        <p>
          Dates, times, prices and venues come from organizers and ticket sellers and can change or be wrong. Please check
          with the organizer before you travel or pay. We are not responsible for events, cancellations, changes or
          refunds.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>If you submit an event</H2>
        <ul className="list-disc pl-5">
          <li>You confirm the details are true and that you are allowed to share them, and any links or images you include.</li>
          <li>Do not submit anything misleading, unlawful, hateful, or spam.</li>
          <li>We decide what appears. We may approve, edit, reject or remove any event at any time.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Using the site fairly</H2>
        <p>
          Do not try to break, overload or get around the security of the site, and do not copy it in bulk with automated
          tools.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Other websites</H2>
        <p>Links on OutSyde lead to sites we do not control. We are not responsible for what they contain.</p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Our responsibility</H2>
        <p>
          We work to keep the site accurate and available, but we provide it as it is. To the extent the law allows, we are
          not liable for losses that come from using it or relying on event details.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Questions</H2>
        <p>
          Write to <ContactLine />. We may update these terms and will change the date at the top when we do.
        </p>
      </section>
    </LegalLayout>
  );
}