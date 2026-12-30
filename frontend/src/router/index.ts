import { createRouter, createWebHistory } from "vue-router";
import { roleNavigationGuard } from "@/router/roleGuard";
import AccountSettingsPage from "@/views/AccountSettingsPage.vue";
import AddSpacePage from "@/views/AddSpacePage.vue";
import AdminEventFormPage from "@/views/AdminEventFormPage.vue";
import AdminEventsPage from "@/views/AdminEventsPage.vue";
import AdminModerationPage from "@/views/AdminModerationPage.vue";
import AdminSpaceValidationPage from "@/views/AdminSpaceValidationPage.vue";
import MunicipalityDashboardPage from "@/views/MunicipalityDashboardPage.vue";
import EditSpacePage from "@/views/EditSpacePage.vue";
import EventDetailPage from "@/views/EventDetailPage.vue";
import ExploreListPage from "@/views/ExploreListPage.vue";
import ExploreMapPage from "@/views/ExploreMapPage.vue";
import FavoritesPage from "@/views/FavoritesPage.vue";
import ForgotPasswordPage from "@/views/ForgotPasswordPage.vue";
import LandlordDashboardPage from "@/views/LandlordDashboardPage.vue";
import LandlordSpacesPage from "@/views/LandlordSpacesPage.vue";
import LoginPage from "@/views/LoginPage.vue";
import PublicProfilePage from "@/views/PublicProfilePage.vue";
import RegisterPage from "@/views/RegisterPage.vue";
import BookingCheckoutPage from "@/views/BookingCheckoutPage.vue";
import CreatorBookingsPage from "@/views/CreatorBookingsPage.vue";
import ManagePopupEventPage from "@/views/ManagePopupEventPage.vue";
import LandlordBookingsPage from "@/views/LandlordBookingsPage.vue";
import PrivacyPage from "@/views/PrivacyPage.vue";
import SpaceDetailPage from "@/views/SpaceDetailPage.vue";
import TermsPage from "@/views/TermsPage.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Full-screen authentication routes (fuori da AppShell)
    {
      path: "/login",
      name: "login",
      component: LoginPage,
      meta: { guestOnly: true, fullScreenLayout: true }
    },
    {
      path: "/register",
      name: "register",
      component: RegisterPage,
      meta: { guestOnly: true, fullScreenLayout: true }
    },
    {
      path: "/forgot-password",
      name: "forgot-password",
      component: ForgotPasswordPage,
      meta: { guestOnly: true, fullScreenLayout: true }
    },

    // Public exploration hubs & secondary detail routes (dentro AppShell)
    {
      path: "/",
      name: "explore-map",
      component: ExploreMapPage
    },
    {
      path: "/explore",
      alias: ["/explore/list"],
      name: "explore-list",
      component: ExploreListPage
    },
    {
      path: "/events/:id",
      name: "event-detail",
      component: EventDetailPage
    },
    {
      path: "/spaces/:id",
      name: "space-detail",
      component: SpaceDetailPage
    },
    {
      path: "/spaces/:id/book",
      name: "booking-checkout",
      component: BookingCheckoutPage,
      meta: { requiresAuth: true, allowedRoles: ["CREATOR"] }
    },
    {
      path: "/creator/bookings",
      name: "creator-bookings",
      component: CreatorBookingsPage,
      meta: { requiresAuth: true, allowedRoles: ["CREATOR"] }
    },
    {
      path: "/creator/bookings/:id/popup",
      name: "manage-popup-event",
      component: ManagePopupEventPage,
      meta: { requiresAuth: true, allowedRoles: ["CREATOR"] }
    },
    {
      path: "/users/:id/public",
      alias: ["/users/:id"],
      name: "public-profile",
      component: PublicProfilePage
    },

    {
      path: "/favorites",
      name: "favorites",
      component: FavoritesPage,
      meta: { requiresAuth: true }
    },

    // Documenti legali pubblici (dentro AppShell)
    {
      path: "/termini",
      alias: ["/terms"],
      name: "terms",
      component: TermsPage
    },
    {
      path: "/privacy",
      name: "privacy",
      component: PrivacyPage
    },

    // Authenticated account & multi-role settings
    {
      path: "/profile",
      alias: ["/account"],
      name: "account-settings",
      component: AccountSettingsPage,
      meta: { requiresAuth: true }
    },

    // Landlord workspace routes
    {
      path: "/landlord",
      alias: ["/landlord/dashboard"],
      name: "landlord-dashboard",
      component: LandlordDashboardPage,
      meta: { requiresAuth: true, allowedRoles: ["LANDLORD"] }
    },
    {
      path: "/landlord/spaces",
      name: "landlord-spaces",
      component: LandlordSpacesPage,
      meta: { requiresAuth: true, allowedRoles: ["LANDLORD"] }
    },
    {
      path: "/landlord/spaces/new",
      name: "landlord-space-create",
      component: AddSpacePage,
      meta: { requiresAuth: true, allowedRoles: ["LANDLORD"] }
    },
    {
      path: "/landlord/spaces/:id/edit",
      name: "landlord-space-edit",
      component: EditSpacePage,
      meta: { requiresAuth: true, allowedRoles: ["LANDLORD"] }
    },
    {
      path: "/landlord/bookings",
      name: "landlord-bookings",
      component: LandlordBookingsPage,
      meta: { requiresAuth: true, allowedRoles: ["LANDLORD"] }
    },

    // Municipality read-only analytics workspace
    {
      path: "/municipality/dashboard",
      alias: ["/municipality"],
      name: "municipality-dashboard",
      component: MunicipalityDashboardPage,
      meta: { requiresAuth: true, allowedRoles: ["PUBLIC_ENTITY", "ADMIN"] }
    },

    // Admin custom events workspace
    {
      path: "/admin/moderation",
      name: "admin-moderation",
      component: AdminModerationPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },
    {
      path: "/admin/events",
      name: "admin-events",
      component: AdminEventsPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },
    {
      path: "/admin/events/new",
      name: "admin-event-new",
      component: AdminEventFormPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },
    {
      path: "/admin/events/:id/edit",
      name: "admin-event-edit",
      component: AdminEventFormPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },

    // Admin validation workspace
    {
      path: "/admin/validation",
      alias: ["/admin/spaces"],
      name: "admin-space-validation",
      component: AdminSpaceValidationPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },

    // Fallback
    {
      path: "/:pathMatch(.*)*",
      redirect: "/"
    }
  ]
});

router.beforeEach(roleNavigationGuard);

export default router;
