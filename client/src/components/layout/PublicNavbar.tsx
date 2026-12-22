import { FC } from "react";
import { Link, useLocation } from "react-router-dom";
import Button from "@/components/inputs/Button";
import LensLogo from "/logo-mark.png";
import { LuMenu } from "react-icons/lu";
import LanguageSelector from '@/components/inputs/LanguageSelector';
import { useI18n } from '@/i18n/i18n';

interface PublicNavbarProps {
  variant?: "landing" | "auth";
}

// Everything on the bar is white on `--signal`, so the focus ring is white too.
const onBarFocus = "focus-visible:outline-white";
const barLinkClassName = `inline-flex h-(--control-md) items-center rounded-md px-3 type-body text-white transition-colors duration-(--dur-state) hover:bg-white/15 ${onBarFocus}`;
const barCurrentClassName = `inline-flex h-(--control-md) items-center rounded-md bg-white px-3 type-body text-(--signal) ${onBarFocus}`;
const barButtonClassName = `bg-white text-(--signal) hover:bg-white/90 ${onBarFocus}`;
const barLanguageClassName = `border-transparent bg-transparent text-white hover:border-transparent hover:bg-white/15 [&_svg]:text-white ${onBarFocus}`;
const menuLinkClassName = "flex h-10 items-center rounded-md px-3 type-body text-(--ink) hover:bg-(--surface)";
const menuCurrentClassName = "flex h-10 items-center rounded-md bg-(--signal-soft) px-3 type-body text-(--ink)";

const PublicNavbar: FC<PublicNavbarProps> = ({ variant = "landing" }) => {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const isCurrent = (to: string) => pathname === to;

  // Section links only make sense beside the landing page's own content.
  const sectionLinks =
    variant === "landing"
      ? [
          { label: t('nav.howItWorks'), href: "/#how-it-works" },
          { label: t('nav.pricing'), href: "/#pricing" },
          { label: t('nav.faq'), href: "/#faq" },
        ]
      : [];
  const signIn = { label: t('nav.signIn'), to: "/auth/login" };
  const signUp = { label: t('nav.createAccount'), to: "/auth/signup" };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-(--signal) text-white">
      <nav
        className="app-container flex h-full items-center justify-between"
        aria-label={t('nav.main')}
      >
        <Link
          to="/"
          aria-label={t('nav.home')}
          className={`rounded-md ${onBarFocus}`}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          {/* The mark is drawn in the brand blue; on the blue bar it is shown in white. */}
          <img
            src={LensLogo}
            alt="Lens Music"
            className="h-5 w-auto brightness-0 invert"
          />
        </Link>

        <ul
          className="hidden md:flex items-center gap-1 list-none m-0 p-0"
          role="list"
        >
          {sectionLinks.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={barLinkClassName}>
                {label}
              </a>
            </li>
          ))}
          {variant === "auth" && (
            <li>
              <Link to="/" className={barLinkClassName}>
                {t('nav.backHome')}
              </Link>
            </li>
          )}
          <li className="pl-1">
            <LanguageSelector compact className={barLanguageClassName} />
          </li>
          <li>
            <Link
              to={signIn.to}
              className={isCurrent(signIn.to) ? barCurrentClassName : barLinkClassName}
              aria-current={isCurrent(signIn.to) ? "page" : undefined}
            >
              {signIn.label}
            </Link>
          </li>
          <li className="pl-2">
            <Button
              route={signUp.to}
              primary
              className={barButtonClassName}
              aria-current={isCurrent(signUp.to) ? "page" : undefined}
            >
              {signUp.label}
            </Button>
          </li>
        </ul>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSelector compact className={barLanguageClassName} />
          <details
            className="relative"
            id="mobile-nav"
            onClick={(event) => {
              // Close the menu once a link inside it is chosen.
              if ((event.target as HTMLElement).closest("a")) {
                event.currentTarget.open = false;
              }
            }}
          >
            <summary
              className={`grid size-(--control-md) cursor-pointer list-none place-items-center rounded-md text-white hover:bg-white/15 [&::-webkit-details-marker]:hidden ${onBarFocus}`}
              aria-label={t('nav.openMenu')}
            >
              <LuMenu className="size-5" aria-hidden="true" />
            </summary>
            <div className="absolute top-full right-0 mt-2 w-64 max-w-[calc(100vw-40px)] rounded-md border border-(--line) bg-(--paper) p-1 text-(--ink) shadow-(--shadow-menu) animate-in fade-in-0 slide-in-from-top-1 duration-150">
              <ul
                className="flex flex-col gap-1 list-none m-0 p-0"
                role="list"
              >
                {sectionLinks.map(({ label, href }) => (
                  <li key={label}>
                    <a href={href} className={menuLinkClassName}>
                      {label}
                    </a>
                  </li>
                ))}
                {variant === "auth" && (
                  <li>
                    <Link to="/" className={menuLinkClassName}>
                      {t('nav.backHome')}
                    </Link>
                  </li>
                )}
                <li>
                  <Link
                    to={signIn.to}
                    className={isCurrent(signIn.to) ? menuCurrentClassName : menuLinkClassName}
                    aria-current={isCurrent(signIn.to) ? "page" : undefined}
                  >
                    {signIn.label}
                  </Link>
                </li>
                <li className="mt-1">
                  <Button route={signUp.to} className="w-full">
                    {signUp.label}
                  </Button>
                </li>
              </ul>
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
};

export default PublicNavbar;
