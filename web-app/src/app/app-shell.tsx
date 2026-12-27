"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { SidebarProvider, SidebarTrigger } from "../components/ui/sidebar";
import { AppSidebar } from "../components/app-sidebar";
import { ThemeToggle } from "../components/toggle-theme";
import { LanguageToggle } from "../components/ui/languageToggle";
import { AuthProvider } from "../components/contexts/authContext";
import { SessionRefreshGate } from "../components/auth/session-refresh-gate";
import { NotificationsProvider } from "../components/contexts/notificationsContext";

type AppShellProps = Readonly<{
  children: React.ReactNode;
  hasAuthToken: boolean;
  hasRefreshToken: boolean;
}>;

// Each screen gets its own <title>: the app pages had none, so a screen
// reader announced nothing when moving between them (accessibility audit, 09/12).
const PAGE_TITLE_KEYS: Record<string, string> = {
  "/dashboard": "sidebar.dashboard",
  "/artwork-gallery": "sidebar.artwork_gallery",
  "/dmca": "sidebar.dmca",
  "/profile": "sidebar.profile",
  "/login": "login_page.sign_in",
  "/sign-up": "sign_up_page.sign_up",
};

const MAIN_CONTENT_ID = "main-content";

function PageTitle({ pathname }: { pathname: string | null }) {
  const { t, i18n } = useTranslation();
  useEffect(() => {
    const key = pathname ? PAGE_TITLE_KEYS[pathname] : undefined;
    if (key) document.title = `${t(key)} · VigilArt`;
  }, [pathname, t, i18n.language]);
  return null;
}

// First stop of the Tab key: without it, a keyboard user went through about
// 10 controls (menu, theme, language) before reaching the content of every
// page (accessibility audit, 09/12, point 5). Hidden until it gets focus.
function SkipLink() {
  const { t } = useTranslation();
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:shadow-md focus:outline-none focus:ring-2 focus:ring-ring"
    >
      {t("common.skip_to_content")}
    </a>
  );
}

// The signed-in application shell, unchanged. It lives in its own file so
// layout-client.tsx can load it lazily: these providers pull in Firebase and
// i18next, and an anonymous visitor on the landing page has no use for either.
export function AppShell({
  children,
  hasAuthToken,
  hasRefreshToken,
}: AppShellProps) {
  const pathname = usePathname();
  const noSidebarRoutes = ["/login", "/sign-up"];
  const showSidebar = !noSidebarRoutes.includes(pathname || "");
  const shouldRefreshSession = showSidebar && !hasAuthToken && hasRefreshToken;
  const sidebarShell = (
    // The toggle only exists on mobile, so the desktop sidebar is pinned open:
    // otherwise a stored collapsed state (or Ctrl+B) would leave no way back.
    <SidebarProvider open>
      <AppSidebar />
      {/* pt-14 keeps page content below the phone menu bar. */}
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="w-full min-h-screen overflow-x-hidden pt-14 outline-none md:pt-0"
      >
        <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center border-b bg-background px-2 md:hidden">
          <SidebarTrigger className="size-11" />
        </div>
        {children}
      </main>
    </SidebarProvider>
  );

  const shell = showSidebar ? (
    shouldRefreshSession ? (
      <SessionRefreshGate enabled>
        <AuthProvider>
          <NotificationsProvider>{sidebarShell}</NotificationsProvider>
        </AuthProvider>
      </SessionRefreshGate>
    ) : (
      <AuthProvider>
        <NotificationsProvider>{sidebarShell}</NotificationsProvider>
      </AuthProvider>
    )
  ) : (
    <main
      id={MAIN_CONTENT_ID}
      tabIndex={-1}
      className="w-full min-h-screen overflow-x-hidden outline-none"
    >
      <div className="fixed top-4 right-4 flex items-center justify-evenly space-x-4 z-50">
        <ThemeToggle />
        <LanguageToggle />
      </div>
      {children}
    </main>
  );

  return (
    <>
      <PageTitle pathname={pathname} />
      <SkipLink />
      {shell}
    </>
  );
}
