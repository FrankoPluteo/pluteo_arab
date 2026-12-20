'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import NavSearch from './NavSearch';
import { discoverySetsPath, giftCardsPath, seasonPath, shopPath, testersPath } from '@/lib/urls';
import { SEASON_SLUGS } from '@/lib/seasons';
import styles from '@/styles/navbar.module.css';
import logoicon from '../public/Pluteo Logo Icon.svg';

export default function Navbar() {
  const [mounted, setMounted] = useState(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Desktop SHOP dropdown is CSS-driven (:hover / :focus-within); this hides it after a
  // link inside is clicked, until the pointer leaves the dropdown area.
  const [dropdownForceClosed, setDropdownForceClosed] = useState(false);
  const totalItems = useCart((state) => state.getTotalItems());
  const pathname = usePathname();
  const isHome = pathname === '/';
  const { t, language, setLanguage } = useLanguage();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isHome) {
      setIsScrolledPastHero(true);
      return;
    }
    const handleScroll = () => {
      setIsScrolledPastHero(window.scrollY >= window.innerHeight - 80);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  // Close drawer on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isTransparent = isHome && !isScrolledPastHero;

  // SHOP opens a dropdown: perfumes, 5 ml testers, discovery sets, gift cards, and a
  // "search by season" submenu listing the four seasons.
  const shopLinks = [
    { href: shopPath(), label: t.nav.products },
    { href: testersPath(), label: t.nav.testers },
    { href: discoverySetsPath(), label: t.nav.discoverySets },
    { href: giftCardsPath(), label: t.nav.giftCards },
  ];

  const seasonLinks = SEASON_SLUGS.map((season) => ({ href: seasonPath(season), label: t.seasons[season] }));

  const navLinks: { href: string; label: string; children?: typeof shopLinks; seasons?: typeof seasonLinks }[] = [
    { href: '/', label: t.nav.home },
    { href: shopPath(), label: t.nav.shop, children: shopLinks, seasons: seasonLinks },
    { href: '/find-your-scent', label: t.nav.findYourScent },
    { href: '/about', label: t.nav.about },
    { href: '/contact', label: t.nav.contact },
  ];

  return (
    <>
      <nav className={`${styles.navbar} ${isTransparent ? styles.navbarTransparent : styles.navbarSolid}`}>
        {/* Desktop nav links — left */}
        <div className={styles.navLinks}>
          {navLinks.map((link) =>
            link.children ? (
              // Opens on hover and on keyboard focus (:focus-within), see .dropdown
              <div
                key={link.href}
                className={`${styles.dropdown} ${dropdownForceClosed ? styles.dropdownForceClosed : ''}`}
                onClick={(e) => {
                  // Any link (trigger, item or season) closes it; the season button does not
                  if (!(e.target as HTMLElement).closest('a')) return;
                  (document.activeElement as HTMLElement | null)?.blur();
                  setDropdownForceClosed(true);
                }}
                onMouseLeave={() => setDropdownForceClosed(false)}
                onFocus={() => setDropdownForceClosed(false)}
              >
                <Link href={link.href} className={`${styles.navbarLink} ${styles.dropdownTrigger}`} aria-haspopup="true">
                  {link.label}
                  <span className={styles.dropdownCaret} aria-hidden="true" />
                </Link>
                <div className={styles.dropdownMenu}>
                  {link.children.map((child) => (
                    <Link key={child.href} href={child.href} className={styles.dropdownLink}>
                      {child.label}
                    </Link>
                  ))}
                  {link.seasons && (
                    // Flyout to the right; opens on hover and keyboard focus like the menu itself
                    <div className={styles.dropdownSub}>
                      <button type="button" className={`${styles.dropdownLink} ${styles.dropdownSubTrigger}`} aria-haspopup="true">
                        {t.nav.bySeason}
                        <span className={styles.dropdownSubCaret} aria-hidden="true" />
                      </button>
                      <div className={styles.dropdownSubMenu}>
                        {link.seasons.map((season) => (
                          <Link key={season.href} href={season.href} className={styles.dropdownLink}>
                            {season.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <Link key={link.href} href={link.href} className={styles.navbarLink}>
                {link.label}
              </Link>
            )
          )}
        </div>

        {/* Mobile hamburger — left */}
        <button
          className={styles.hamburger}
          onClick={() => setMenuOpen(true)}
          aria-label="Otvori izbornik"
          aria-expanded={menuOpen}
        >
          <span className={styles.hamburgerLine} />
          <span className={styles.hamburgerLine} />
          <span className={styles.hamburgerLine} />
        </button>

        {/* Logo — center */}
        <Link className={styles.logoiconimg} href="/">
          <Image
            src={logoicon}
            alt="Pluteo logo"
            width={70}
            height={40}
            className={isTransparent ? styles.logoInverted : ''}
          />
        </Link>

        {/* Search — right of logo on desktop, centered on mobile */}
        <NavSearch inverted={isTransparent} />

        {/* Icons — right */}
        <div className={styles.navRight}>
          <button
            className={styles.langToggle}
            onClick={() => setLanguage(language === 'hr' ? 'en' : 'hr')}
            aria-label={t.languageSwitcher.label}
          >
            {language === 'hr' ? 'EN' : 'HR'}
          </button>

          <Link href="/cart" className={`${styles.navbarLink} ${styles.cartLink}`} aria-label={t.nav.cart}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            {mounted && totalItems > 0 && (
              <span className={styles.cartBadge}>{totalItems}</span>
            )}
          </Link>
        </div>
      </nav>

      {/* Mobile drawer */}
      {menuOpen && (
        <>
          <div
            className={styles.drawerOverlay}
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div className={styles.drawer} role="dialog" aria-modal="true" aria-label="Navigacija">
            <div className={styles.drawerHeader}>
              <Link href="/" onClick={() => setMenuOpen(false)}>
                <Image src={logoicon} alt="Pluteo" width={56} height={32} />
              </Link>
              <button
                className={styles.drawerClose}
                onClick={() => setMenuOpen(false)}
                aria-label="Zatvori izbornik"
              >
                ✕
              </button>
            </div>

            <nav className={styles.drawerNav}>
              {navLinks.map((link) =>
                link.children ? (
                  <div key={link.href} className={styles.drawerGroup}>
                    <span className={styles.drawerGroupLabel}>{link.label}</span>
                    {link.children.map((child) => (
                      <Link
                        key={child.href}
                        href={child.href}
                        className={`${styles.drawerLink} ${styles.drawerSubLink}`}
                        onClick={() => setMenuOpen(false)}
                      >
                        {child.label}
                      </Link>
                    ))}
                    {link.seasons && (
                      <div className={styles.drawerSeasons}>
                        <span className={styles.drawerSeasonsLabel}>{t.nav.bySeason}</span>
                        {link.seasons.map((season) => (
                          <Link
                            key={season.href}
                            href={season.href}
                            className={`${styles.drawerLink} ${styles.drawerSubLink} ${styles.drawerSeasonLink}`}
                            onClick={() => setMenuOpen(false)}
                          >
                            {season.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={styles.drawerLink}
                    onClick={() => setMenuOpen(false)}
                  >
                    {link.label}
                  </Link>
                )
              )}
            </nav>

            <div className={styles.drawerFooter}>
              <button
                className={styles.drawerLangToggle}
                onClick={() => {
                  setLanguage(language === 'hr' ? 'en' : 'hr');
                  setMenuOpen(false);
                }}
              >
                {language === 'hr' ? 'English' : 'Hrvatski'}
              </button>

              <Link href="/cart" className={styles.drawerLink} style={{ border: 'none', padding: '0' }} onClick={() => setMenuOpen(false)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
              </Link>
            </div>
          </div>
        </>
      )}
    </>
  );
}
