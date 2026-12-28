/** Shown once on each device, before anything else. */
import * as React from "react";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";

// Raise the number when the text changes enough to ask again.
const KEY = "erp-consent:1";

export function Consent({ children }: { children: React.ReactNode }) {
  const [agreed, setAgreed] = React.useState<boolean>();
  React.useEffect(() => setAgreed(!!window.localStorage.getItem(KEY)), []);
  if (agreed === undefined) return null;
  if (agreed) return <>{children}</>;
  return (
    <AuthCard title="Privacy policy and terms" subtitle="Please read before you use the app">
      <div className="mt-4 max-h-[50vh] overflow-auto rounded-xl border border-border p-3">
        <LegalText />
      </div>
      <Button
        className="mt-4 h-12 w-full text-base font-semibold"
        onClick={() => {
          window.localStorage.setItem(KEY, new Date().toISOString());
          setAgreed(true);
        }}
      >
        I agree
      </Button>
    </AuthCard>
  );
}

export function LegalText() {
  return (
    <div className="space-y-4 text-left text-sm text-muted-foreground">
      <Part title="What is saved">
        <li>Your name, and your email address or phone number.</li>
        <li>
          The shop's records: customers' names and phone numbers, what they owe and pay, and stock.
        </li>
        <li>Who made each change, and when.</li>
        <li>
          Your location when you sign up or log in, only if you allow it when your browser asks.
        </li>
        <li>When you last used the app, and your country, taken from your device's time zone.</li>
      </Part>
      <Part title="Where it is kept">
        <li>On Google Firebase servers, and as a copy on your device so the app works offline.</li>
      </Part>
      <Part title="Who can see it">
        <li>The shop owner and the workers they approve can see the shop's records.</li>
        <li>
          The provider of this app can see accounts, shop names, secret keys, activity and sign-in
          locations to run and support the service, but not customers' ledgers through the app.
        </li>
        <li>Your data is not sold.</li>
      </Part>
      <Part title="Your choices">
        <li>You may refuse location access and still use the app.</li>
        <li>Ask the provider of this app to correct or delete your data.</li>
      </Part>
      <Part title="Terms of use">
        <li>
          Keep your password and the shop secret key private. You are responsible for what is done
          with them.
        </li>
        <li>
          Record only true information, and only contact customers who have given you their number.
        </li>
        <li>
          Shop owners are responsible for telling their customers and workers that their details are
          recorded here.
        </li>
        <li>
          The service is provided as it is. Keep your own backup of important records. An account
          that misuses the service may be deactivated.
        </li>
      </Part>
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 font-bold text-foreground">{title}</h3>
      <ul className="list-disc space-y-1 pl-5">{children}</ul>
    </section>
  );
}
