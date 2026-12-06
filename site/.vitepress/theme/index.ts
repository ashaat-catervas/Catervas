import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import { h } from "vue";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/schibsted-grotesk";
import "./brand.css";
import DocTop from "./DocTop.vue";
import DocsHome from "./DocsHome.vue";
import SidebarFoot from "./SidebarFoot.vue";

export default {
  extends: DefaultTheme,
  // Every guide page opens with where it sits and its Markdown buttons; the sidebar ends with the fixed links.
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      "doc-before": () => h(DocTop),
      "sidebar-nav-after": () => h(SidebarFoot),
    }),
  enhanceApp({ app }) {
    app.component("DocsHome", DocsHome);
  },
} satisfies Theme;
