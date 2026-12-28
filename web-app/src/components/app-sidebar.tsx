import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "../components/ui/sidebar"
import { SidebarPreferences } from "./sidebar-preferences"
import Image from "next/image";
import Link from "next/link";
import { useIsIos } from "../hooks/useIsIos";
import { RELEASES_URL } from "../lib/releases";

import { Palette, User, LayoutDashboard, LogOut, ShieldAlert, Smartphone } from "lucide-react"
import { useTranslation } from "react-i18next";

export function AppSidebar() {
  const { t } = useTranslation();
  const isIos = useIsIos();
  // On phones the sidebar is an overlay: close it once a page is chosen.
  const { setOpenMobile } = useSidebar();
  const closeOnPhone = () => setOpenMobile(false);
  const items = [
    {
      title: t("sidebar.dashboard"),
      url: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      title: t("sidebar.artwork_gallery"),
      url: "/artwork-gallery",
      icon: Palette,
    },
    {
      title: t("sidebar.dmca"),
      url: "/dmca",
      icon: ShieldAlert,
    },
    // Profile last: the dashboard is where every session starts.
    {
      title: t("sidebar.profile"),
      url: "/profile",
      icon: User,
    },
  ]
  
  const logout_items = [
    {
      title: t("sidebar.logout"),
      url: "/logout",
      icon: LogOut,
    },
  ]
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="w-full flex items-center justify-center py-4">
          <Image src="/VigilArt_logo_black.png" alt="VigilArt logo" width={100} height={100} className="dark:hidden" priority />
          <Image src="/VigilArt_logo_white.png" alt="VigilArt logo" width={100} height={100} className="hidden dark:block" priority />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <div className="shrink-0 basis-1/4" />
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild className="h-auto px-5 py-4 text-lg [&>svg]:size-5">
                    <Link href={item.url} onClick={closeOnPhone}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="mb-6 shrink-0 gap-3">
        {/* The APK only installs on a phone; on a desktop it is noise,
            and an iPhone or iPad cannot open it. */}
        {!isIos && (
          <SidebarMenu className="md:hidden">
            <SidebarMenuItem>
              <SidebarMenuButton asChild className="h-auto px-5 py-3 text-base [&>svg]:size-5">
                <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
                  <Smartphone />
                  <span>{t("common.download_apk")}</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
        <SidebarPreferences />
        <SidebarMenu>
          {logout_items.map((item) => (
            <SidebarMenuItem key={item.title}>
              {/* A way out, not a destination: quieter than the navigation,
                  and red only once the pointer is on it. */}
              <SidebarMenuButton asChild className="h-auto px-5 py-3 text-base text-sidebar-foreground/70 hover:bg-destructive/10 hover:text-destructive [&>svg]:size-5">
                <Link href={item.url} onClick={closeOnPhone}>
                  <item.icon />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
