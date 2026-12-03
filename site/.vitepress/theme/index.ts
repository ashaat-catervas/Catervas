import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import { h } from "vue";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/schibsted-grotesk";
import "./brand.css";
import AgentNote from "./AgentNote.vue";
import DocsHome from "./DocsHome.vue";

export default {
  extends: DefaultTheme,
  // Every guide page opens with the line for AI agents.
  Layout: () => h(DefaultTheme.Layout, null, { "doc-before": () => h(AgentNote) }),
  enhanceApp({ app }) {
    app.component("DocsHome", DocsHome);
  },
} satisfies Theme;
