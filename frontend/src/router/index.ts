import { createRouter, createWebHistory } from "vue-router";
import { roleNavigationGuard } from "@/router/roleGuard";
import AccountSettingsPage from "@/views/AccountSettingsPage.vue";
import EventDetailPage from "@/views/EventDetailPage.vue";
import ExploreListPage from "@/views/ExploreListPage.vue";
import ExploreMapPage from "@/views/ExploreMapPage.vue";
import ForgotPasswordPage from "@/views/ForgotPasswordPage.vue";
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