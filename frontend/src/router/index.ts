import { createRouter, createWebHistory } from "vue-router";
import EventDetailPage from "@/views/EventDetailPage.vue";
import ExploreListPage from "@/views/ExploreListPage.vue";
import ExploreMapPage from "@/views/ExploreMapPage.vue";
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
    }
  ]
});

export default router;
