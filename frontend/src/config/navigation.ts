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

  if (hasRole("ADMIN")) {
    return [
      {
        id: "admin",
        label: "Validazione",
        icon: "bi-shield-check",
        to: "/admin/validation",
        matchPrefixes: ["/admin"],
        items: []
      },
      {
        id: "explore",
        label: "Esplora",
        icon: "bi-compass",
        to: "/",
        matchPrefixes: ["/", "/explore", "/spaces", "/events", "/users"],
        items: [
          { to: "/", label: "Mappa Trento", icon: "bi-map" },
          {
            to: "/explore",
            label: "Elenco Catalogo",
            icon: "bi-grid",
            matchPrefixes: ["/explore", "/spaces", "/events", "/users"]
          }
        ]
      }
    ];
  }

  if (hasRole("PUBLIC_ENTITY")) {
    return [
      {
        id: "municipality",
        label: "Cruscotto",
        icon: "bi-bar-chart-line",
        to: "/municipality/dashboard",
        matchPrefixes: ["/municipality"],
        items: []
      },
      {
        id: "explore",
        label: "Esplora",
        icon: "bi-compass",
        to: "/",
        matchPrefixes: ["/", "/explore", "/spaces", "/events", "/users"],
        items: [
          { to: "/", label: "Mappa Trento", icon: "bi-map" },
          {
            to: "/explore",
            label: "Elenco Catalogo",
            icon: "bi-grid",
            matchPrefixes: ["/explore", "/spaces", "/events", "/users"]
          }
        ]
      }
    ];
  }

  return [
    {
      id: "explore",
      label: "Esplora",
      icon: "bi-compass",
      to: "/",
      matchPrefixes: ["/", "/explore", "/saved", "/spaces", "/events", "/users"],
      items: [
        { to: "/", label: "Mappa Trento", icon: "bi-map" },
        {
          to: "/explore",
          label: "Elenco Catalogo",
          icon: "bi-grid",
          matchPrefixes: ["/explore", "/spaces", "/events", "/users"]
        },
        { to: "/saved", label: "Eventi Salvati", icon: "bi-heart" }
      ]
    },
    {
      id: "creator",
      label: "I miei Affitti",
      icon: "bi-calendar-check",
      to: hasRole("CREATOR") ? "/creator/bookings" : "/profile#roles",
      matchPrefixes: ["/creator"],
      items: []
    },
    {
      id: "landlord",
      label: "I miei Locali",
      icon: "bi-shop",
      to: hasRole("LANDLORD") ? "/landlord" : "/profile#roles",
      matchPrefixes: ["/landlord"],
      items: hasRole("LANDLORD")
        ? [
            { to: "/landlord", label: "Panoramica", icon: "bi-grid-1x2" },
            {
              to: "/landlord/spaces",
              label: "Elenco Locali",
              icon: "bi-building",
              matchPrefixes: ["/landlord/spaces"]
            },
            { to: "/landlord/spaces/new", label: "Aggiungi Locale", icon: "bi-plus-circle" },
            { to: "/landlord/bookings", label: "Prenotazioni", icon: "bi-calendar2-week" },
            { to: "/landlord/tax-report", label: "Report Fiscale", icon: "bi-file-earmark-text" }
          ]
        : []
    }
  ];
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
