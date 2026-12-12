import { createRouter, createWebHistory } from "vue-router";
import { roleNavigationGuard } from "@/router/roleGuard";
import AccountSettingsPage from "@/views/AccountSettingsPage.vue";
import AddSpacePage from "@/views/AddSpacePage.vue";
import AdminSpaceValidationPage from "@/views/AdminSpaceValidationPage.vue";
import EditSpacePage from "@/views/EditSpacePage.vue";
import EventDetailPage from "@/views/EventDetailPage.vue";
import ExploreListPage from "@/views/ExploreListPage.vue";
import ExploreMapPage from "@/views/ExploreMapPage.vue";
import ForgotPasswordPage from "@/views/ForgotPasswordPage.vue";
import LandlordDashboardPage from "@/views/LandlordDashboardPage.vue";
import LandlordSpacesPage from "@/views/LandlordSpacesPage.vue";
import LoginPage from "@/views/LoginPage.vue";
import PublicProfilePage from "@/views/PublicProfilePage.vue";
import RegisterPage from "@/views/RegisterPage.vue";
import SpaceDetailPage from "@/views/SpaceDetailPage.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "explore-map",
      component: ExploreMapPage
    },
    {
      path: "/explore/list",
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
      path: "/landlord",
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
      path: "/admin/spaces",
      name: "admin-space-validation",
      component: AdminSpaceValidationPage,
      meta: { requiresAuth: true, allowedRoles: ["ADMIN"] }
    },
    {
      path: "/login",
      name: "login",
      component: LoginPage,
      meta: { guestOnly: true }
    },
    {
      path: "/register",
      name: "register",
      component: RegisterPage,
      meta: { guestOnly: true }
    },
    {
      path: "/forgot-password",
      name: "forgot-password",
      component: ForgotPasswordPage,
      meta: { guestOnly: true }
    },
    {
      path: "/account",
      name: "account-settings",
      component: AccountSettingsPage,
      meta: { requiresAuth: true }
    },
    {
      path: "/users/:id/public",
      name: "public-profile",
      component: PublicProfilePage
    }
  ]
});

router.beforeEach(roleNavigationGuard);

export default router;
