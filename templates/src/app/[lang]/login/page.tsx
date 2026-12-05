import { LoginCards } from "@aces/features/lib/demo/login-cards";
import { scenario } from "@aces/features/lib/demo/scenario";

export const metadata = { title: `Log in | ${scenario.brand}`, robots: { index: false } };

/** Demo-only fake login (personas from demo/scenario.json). Delete if the brand has no login. */
export default function LoginPage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-16" data-slot="demo-login">
      <h1 className="typo-h2 mb-2">Log in</h1>
      <p className="text-muted mb-8">Demo accounts. Pick one to sign in.</p>
      <LoginCards />
    </section>
  );
}
