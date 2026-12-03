import {
  BookOpenIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ClipboardListIcon,
  CpuIcon,
  GraduationCapIcon,
  LayoutGridIcon,
  ListChecksIcon,
  MapPinIcon,
  PlayIcon,
  SettingsIcon,
  ShapesIcon,
  SunIcon,
  UserCogIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/lib/roles";

export type NavItem = { label: string; href: string; icon: LucideIcon };
export type NavGroup = {
  title: string;
  items: NavItem[];
  /** The group folds away behind its title; it opens by itself while one of its pages is shown. */
  collapsible?: boolean;
};

/**
 * Grouped by subject, not by «master data vs. operations»: Kurse are runs and belong to planning,
 * people and places are resources, and every catalogue has its own entry.
 */
const PLANNING_NAV: NavGroup[] = [
  {
    title: "Planung",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutGridIcon },
      { label: "Planungslauf", href: "/planung", icon: PlayIcon },
      { label: "Zeitplan", href: "/zeitplan", icon: CalendarDaysIcon },
      { label: "Kurse", href: "/kurse", icon: ClipboardListIcon },
    ],
  },
  {
    title: "Ressourcen",
    items: [
      { label: "Ausbilder", href: "/ausbilder", icon: UserIcon },
      { label: "Standorte", href: "/standorte", icon: MapPinIcon },
    ],
  },
  {
    title: "Teilnehmende",
    items: [
      { label: "Lernende", href: "/lernende", icon: UsersIcon },
      { label: "Berufsschulen", href: "/berufsschulen", icon: GraduationCapIcon },
    ],
  },
  {
    title: "Kataloge",
    collapsible: true,
    items: [
      { label: "Kurstypen", href: "/kataloge/kurstypen", icon: ShapesIcon },
      { label: "Bildungsplan", href: "/kataloge/bildungsplan", icon: BookOpenIcon },
      { label: "Qualifikationen", href: "/kataloge/qualifikationen", icon: ListChecksIcon },
      { label: "Gerätetypen", href: "/kataloge/geraetetypen", icon: CpuIcon },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Benutzer", href: "/benutzer", icon: UserCogIcon },
      { label: "Einstellungen", href: "/einstellungen", icon: SettingsIcon },
    ],
  },
];

const INSTRUCTOR_NAV: NavGroup[] = [
  {
    title: "Mein Bereich",
    items: [
      { label: "Meine Einsätze", href: "/mein-bereich/einsaetze", icon: CalendarRangeIcon },
      { label: "Profil & Qualifikationen", href: "/mein-bereich/profil", icon: UserIcon },
      { label: "Ferien", href: "/mein-bereich/ferien", icon: SunIcon },
    ],
  },
];

/** Instructors get their own area; every other role sees the planning navigation. */
export function navForRole(role: UserRole | undefined): NavGroup[] {
  return role === "instructor" ? INSTRUCTOR_NAV : PLANNING_NAV;
}

/** An item is active on its own route and on sub-routes; the dashboard only on `/` itself. */
export function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
