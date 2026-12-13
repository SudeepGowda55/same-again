import { SITE } from "@/lib/site";

export function Footer() {
  return (
    <footer className="border-t border-[rgba(255,227,234,0.12)] bg-[var(--color-pom-ink)] px-6 py-12 text-sm text-[rgba(255,227,234,0.65)]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="font-[family-name:var(--font-display)] text-2xl italic text-[var(--color-blush)]">Same Again</div>
          <p className="mt-2 max-w-md">{SITE.disclaimer} Built against Foodics&apos; public developer docs with a mock API and fake data. No Foodics systems are called.</p>
        </div>
        <div className="flex flex-wrap gap-5">
          <a className="hover:text-white" href={SITE.repo} target="_blank" rel="noreferrer">Source on GitHub</a>
          <a className="hover:text-white" href="https://developers.foodics.com/guides/call_center_integration" target="_blank" rel="noreferrer">Foodics Call Center guide</a>
          <a className="hover:text-white" href="https://www.linkedin.com/in/sudeepgowda" target="_blank" rel="noreferrer">Built by Sudeep B D</a>
        </div>
      </div>
    </footer>
  );
}
