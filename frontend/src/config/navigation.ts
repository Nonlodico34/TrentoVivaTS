import type { UserRole } from "@/types/api.types";

export interface NavSubItem {
  to: string;
  label: string;
  icon: string;
  matchPrefixes?: string[];
  accent?: boolean;
}

export interface NavSection {
  id: string;
  label: string;
  icon: string;
  to: string;
  matchPrefixes: string[];
  items: NavSubItem[];
}

export interface MobileTabItem {
  id: string;
  label: string;
  icon: string;
  to: string;
  matchPrefixes: string[];
}

function matchesPath(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => {
    if (prefix === "/") return pathname === "/";
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
  });
}

export function getNavigationSections(
  isAuthenticated: boolean,
  hasRole: (role: UserRole) => boolean
): NavSection[] {
  const sections: NavSection[] = [
    {
      id: "explore",
      label: "Esplora",
      icon: "bi-compass",
      to: "/",
      matchPrefixes: ["/", "/explore", "/spaces", "/events", "/users"],
      items: []
    }
  ];

  if (!isAuthenticated) {
    return sections;
  }

  sections.push({
    id: "favorites",
    label: "Preferiti",
    icon: "bi-heart",
    to: "/favorites",
    matchPrefixes: ["/favorites"],
    items: []
  });

  if (hasRole("CREATOR")) {
    sections.push({
      id: "creator",
      label: "Prenotazioni",
      icon: "bi-bag-check",
      to: "/creator/bookings",
      matchPrefixes: ["/creator"],
      items: []
    });
  }

  if (hasRole("LANDLORD")) {
    sections.push({
      id: "landlord",
      label: "Area Proprietario",
      icon: "bi-shop",
      to: "/landlord",
      matchPrefixes: ["/landlord"],
      items: [
        { to: "/landlord", label: "Panoramica", icon: "bi-grid-1x2" },
        {
          to: "/landlord/spaces",
          label: "I Miei Locali",
          icon: "bi-building",
          matchPrefixes: ["/landlord/spaces"]
        },
        { to: "/landlord/bookings", label: "Prenotazioni & Incassi", icon: "bi-cash-coin" },
        {
          to: "/landlord/spaces/new",
          label: "Nuovo Locale",
          icon: "bi-plus-lg",
          accent: true
        }
      ]
    });
  }

  if (hasRole("PUBLIC_ENTITY")) {
    sections.push({
      id: "municipality",
      label: "Comune",
      icon: "bi-bar-chart-line",
      to: "/municipality/dashboard",
      matchPrefixes: ["/municipality"],
      items: []
    });
  }

  if (hasRole("ADMIN")) {
    sections.push({
      id: "admin",
      label: "Admin",
      icon: "bi-shield-check",
      to: "/admin/validation",
      matchPrefixes: ["/admin"],
      items: [
        {
          to: "/admin/validation",
          label: "Validazione Locali",
          icon: "bi-clipboard-check",
          matchPrefixes: ["/admin/validation", "/admin/spaces"]
        },
        {
          to: "/admin/events",
          label: "Eventi Cittadini",
          icon: "bi-calendar-event",
          matchPrefixes: ["/admin/events"]
        },
        {
          to: "/admin/moderation",
          label: "Moderazione",
          icon: "bi-shield-exclamation",
          matchPrefixes: ["/admin/moderation"]
        }
      ]
    });
  }

  sections.push({
    id: "profile",
    label: "Profilo",
    icon: "bi-person-circle",
    to: "/profile",
    matchPrefixes: ["/profile", "/account"],
    items: []
  });

  return sections;
}

export function getMobileTabItems(
  isAuthenticated: boolean,
  hasRole: (role: UserRole) => boolean
): MobileTabItem[] {
  if (!isAuthenticated) {
    return [
      {
        id: "explore",
        label: "Esplora",
        icon: "bi-compass",
        to: "/",
        matchPrefixes: ["/", "/explore", "/events", "/spaces"]
      },
      {
        id: "login",
        label: "Accedi",
        icon: "bi-box-arrow-in-right",
        to: "/login",
        matchPrefixes: ["/login"]
      },
      {
        id: "register",
        label: "Registrati",
        icon: "bi-person-plus",
        to: "/register",
        matchPrefixes: ["/register"]
      }
    ];
  }

  const tabs: MobileTabItem[] = [
    {
      id: "explore",
      label: "Esplora",
      icon: "bi-compass",
      to: "/",
      matchPrefixes: ["/", "/explore", "/events", "/spaces"]
    },
    {
      id: "favorites",
      label: "Preferiti",
      icon: "bi-heart",
      to: "/favorites",
      matchPrefixes: ["/favorites"]
    }
  ];

  if (hasRole("CREATOR")) {
    tabs.push({
      id: "creator",
      label: "Prenotazioni",
      icon: "bi-bag-check",
      to: "/creator/bookings",
      matchPrefixes: ["/creator"]
    });
  }

  if (hasRole("LANDLORD")) {
    tabs.push({
      id: "landlord",
      label: "Host",
      icon: "bi-shop",
      to: "/landlord",
      matchPrefixes: ["/landlord"]
    });
  } else if (hasRole("ADMIN")) {
    tabs.push({
      id: "admin",
      label: "Admin",
      icon: "bi-shield-check",
      to: "/admin/validation",
      matchPrefixes: ["/admin"]
    });
  } else if (hasRole("PUBLIC_ENTITY")) {
    tabs.push({
      id: "municipality",
      label: "Comune",
      icon: "bi-bar-chart-line",
      to: "/municipality/dashboard",
      matchPrefixes: ["/municipality"]
    });
  }

  tabs.push({
    id: "profile",
    label: "Profilo",
    icon: "bi-person-circle",
    to: "/profile",
    matchPrefixes: ["/profile", "/account"]
  });

  return tabs;
}

export function resolveActiveSection(
  sections: NavSection[],
  pathname: string
): NavSection | undefined {
  return sections.find((sec) => matchesPath(pathname, sec.matchPrefixes));
}

export function isSubItemActive(item: NavSubItem, pathname: string): boolean {
  if (item.to === "/") return pathname === "/";
  if (item.to === "/landlord") {
    return pathname === "/landlord" || pathname === "/landlord/dashboard";
  }
  if (item.to === "/landlord/spaces" && pathname === "/landlord/spaces/new") {
    return false;
  }
  if (item.matchPrefixes && item.matchPrefixes.length > 0) {
    return matchesPath(pathname, item.matchPrefixes);
  }
  return pathname === item.to;
}

export function isMobileTabActive(tab: MobileTabItem, pathname: string): boolean {
  return matchesPath(pathname, tab.matchPrefixes);
}