import type { ReactNode } from "react";

// Split card for the sign-in and sign-up pages: brand panel on the left (desktop only), form on the right.
export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-card mx-auto w-full max-w-4xl">
      <div className="auth-brand">
        <p className="auth-kicker">Mental Math Atelier</p>
        <p className="auth-tagline">Calculate in your head, one column at a time.</p>
        <ul className="auth-benefits">
          <li>Ten minutes a day is enough to see real progress.</li>
          <li>The Eleven Rule and mod 9 checks show you when a slip happens.</li>
          <li>Your progress is saved to your account.</li>
        </ul>
      </div>
      <div className="auth-form">{children}</div>
    </div>
  );
}
