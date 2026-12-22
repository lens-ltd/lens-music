import { FC } from "react";
import { Link } from "react-router-dom";
import Button from "@/components/inputs/Button";
import LensLogo from "/logo-mark.png";
import { LuMenu } from "react-icons/lu";
import LanguageSelector from '@/components/inputs/LanguageSelector';
import { useI18n } from '@/i18n/i18n';

interface PublicNavbarProps {
  scrolled?: boolean;
  variant?: "landing" | "auth";
}

const PublicNavbar: FC<PublicNavbarProps> = ({
  scrolled,
  variant = "landing",
}) => {
  const { t } = useI18n();
  const landingLinks = [
    { label: t('nav.howItWorks'), href: "/#how-it-works" },
    { label: t('nav.pricing'), href: "/#pricing" },
    { label: t('nav.faq'), href: "/#faq" },
  ];

  const authCta = { label: t('nav.signIn'), to: "/auth/login" };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 border-b bg-(--paper) transition-colors duration-(--dur-state) ${
        scrolled || variant === "auth" ? "border-(--line)" : "border-transparent"
      }`}
      style={{ height: "64px" }}
    >
      <nav
        className="app-container flex h-full items-center justify-between"
        aria-label={t('nav.main')}
      >
        <Link
          to="/"
          aria-label={t('nav.home')}
          className="rounded-(--radius-control) outline-none"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <img
            src={LensLogo}
            alt="Lens Music"
            className="h-5 w-auto"
          />
        </Link>

        {variant === "auth" ? (
          <ul className="flex items-center gap-2 sm:gap-3 list-none m-0 p-0" role="list">
            <li><LanguageSelector compact /></li>
            <li className="hidden sm:block">
              <Link
                to="/"
                className="link-sweep type-body text-(--muted) hover:text-(--ink)"
              >
                {t('nav.backHome')}
              </Link>
            </li>
            <li>
              <Button route={authCta.to} primary>
                {authCta.label}
              </Button>
            </li>
          </ul>
        ) : (
          <>
            <ul
              className="hidden md:flex items-center gap-1 list-none m-0 p-0"
              role="list"
            >
              {landingLinks.map(({ label, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    className="inline-flex h-(--control-md) items-center rounded-(--radius-control) px-3 type-body text-(--ink) transition-colors duration-(--dur-state) hover:bg-(--surface)"
                  >
                    {label}
                  </a>
                </li>
              ))}
              <li className="pl-1">
                <LanguageSelector compact />
              </li>
              <li>
                <Link
                  to="/auth/login"
                  className="inline-flex h-(--control-md) items-center rounded-(--radius-control) px-3 type-body text-(--ink) transition-colors duration-(--dur-state) hover:bg-(--surface)"
                >
                  {t('nav.signIn')}
                </Link>
              </li>
              <li className="pl-2">
                <Button route="/auth/signup" primary>
                  {t('nav.createAccount')}
                </Button>
              </li>
            </ul>

            <div className="flex items-center gap-2 md:hidden">
              <LanguageSelector compact />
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
                className="grid size-(--control-md) cursor-pointer list-none place-items-center rounded-(--radius-control) hover:bg-(--surface) [&::-webkit-details-marker]:hidden"
                aria-label={t('nav.openMenu')}
              >
                <LuMenu className="size-5" aria-hidden="true" />
              </summary>
              <div className="absolute top-full right-0 mt-2 w-64 rounded-(--radius-control) bg-(--paper) p-2 shadow-(--shadow-menu) animate-in fade-in-0 slide-in-from-top-1 duration-150">
                <ul
                  className="flex flex-col gap-1 list-none m-0 p-0"
                  role="list"
                >
                  {landingLinks.map(({ label, href }) => (
                    <li key={label}>
                      <a
                        href={href}
                        className="flex h-10 items-center rounded-(--radius-control) px-3 type-body text-(--ink) hover:bg-(--surface)"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                  <li>
                    <Link
                      to="/auth/login"
                      className="flex h-10 items-center rounded-(--radius-control) px-3 type-body text-(--ink) hover:bg-(--surface)"
                    >
                      {t('nav.signIn')}
                    </Link>
                  </li>
                  <li className="mt-2">
                    <Button route="/auth/signup" primary className="w-full">
                      {t('nav.createAccount')}
                    </Button>
                  </li>
                </ul>
              </div>
              </details>
            </div>
          </>
        )}
      </nav>
    </header>
  );
};

export default PublicNavbar;
