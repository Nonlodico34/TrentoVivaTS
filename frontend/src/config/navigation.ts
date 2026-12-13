import type { UserRole } from "@/types/api.types";

export interface NavSubItem {
  to: string;
  label: string;
  icon: string;
  matchPrefixes?: string[];
}

export interface NavSection {
  id: string;
  label: string;
  icon: string;
  to: string;
  matchPrefixes: string[];
  items: NavSubItem[];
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
  if (!isAuthenticated) {
    return [
      { id: "map", label: "Mappa", icon: "bi-map", to: "/", matchPrefixes: ["/"], items: [] },
      {
        id: "explore",
        label: "Elenco",
        icon: "bi-grid",
        to: "/explore",
        matchPrefixes: ["/explore", "/spaces", "/events", "/users"],
        items: []
      },
      {
        id: "login",
        label: "Accedi",
        icon: "bi-box-arrow-in-right",
        to: "/login",
        matchPrefixes: ["/login"],
        items: []
      },
      {
        id: "register",
        label: "Registrati",
        icon: "bi-person-plus",
        to: "/register",
        matchPrefixes: ["/register"],
        items: []
      }
    ];
  }

  const sections: NavSection[] = [
    {
      id: "explore",
      label: "Esplora Trento",
      icon: "bi-compass",
      to: "/",
      matchPrefixes: ["/", "/explore", "/spaces", "/events", "/users"],
      items: [
        { to: "/", label: "Mappa Interattiva", icon: "bi-map" },
        {
          to: "/explore",
          label: "Elenco Eventi e Locali",
          icon: "bi-grid",
          matchPrefixes: ["/explore", "/spaces", "/events", "/users"]
        }
      ]
    }
  ];

    if (hasRole("CREATOR")) {
    sections.push({
      id: "creator",
      label: "Area Creatore",
      icon: "bi-bag-check",
      to: "/creator/bookings",
      matchPrefixes: ["/creator"],
      items: [
        { to: "/creator/bookings", label: "Le Mie Prenotazioni", icon: "bi-calendar2-check" }
      ]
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
        { to: "/landlord", label: "Dashboard Proprietario", icon: "bi-grid-1x2" },
        {
          to: "/landlord/spaces",
          label: "I Miei Locali",
          icon: "bi-building",
          matchPrefixes: ["/landlord/spaces"]
        },
        { to: "/landlord/spaces/new", label: "Inserisci Locale", icon: "bi-plus-circle" },
        { to: "/landlord/bookings", label: "Prenotazioni & Incassi", icon: "bi-cash-coin" }
      ]
    });
  }

  if (hasRole("PUBLIC_ENTITY")) {
    sections.push({
      id: "municipality",
      label: "Comune di Trento",
      icon: "bi-bar-chart-line",
      to: "/municipality/dashboard",
      matchPrefixes: ["/municipality"],
      items: []
    });
  }

  if (hasRole("ADMIN")) {
    sections.push({
      id: "admin",
      label: "Validazione Admin",
      icon: "bi-shield-check",
      to: "/admin/validation",
      matchPrefixes: ["/admin"],
      items: []
    });
  }

  sections.push({
    id: "profile",
    label: "Account & Ruoli",
    icon: "bi-person-gear",
    to: "/profile",
    matchPrefixes: ["/profile", "/account"],
    items: []
  });

  return sections;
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
