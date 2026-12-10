import { createRouter, createWebHistory } from "vue-router";
import ExploreListPage from "@/views/ExploreListPage.vue";
import ExploreMapPage from "@/views/ExploreMapPage.vue";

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
    }
  ]
});

export default router;
