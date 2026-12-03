<script setup lang="ts">
// A short line at the top of every guide page for AI agents, as Linear's docs have: where the same page is as
// Markdown, and where the list of every page is. The .md files and llms.txt are written by buildEnd in config.mts.
import { computed } from "vue";
import { useRoute } from "vitepress";

const route = useRoute();
const markdown = computed(() => `${route.path.replace(/\.html$/, "").replace(/\/$/, "")}.md`);
</script>

<template>
  <p class="agent-note">
    <span class="agent-note-label">For AI agents</span>
    Read this page as Markdown at <a :href="markdown" target="_self">{{ markdown }}</a>, and every page in
    <a href="/llms.txt" target="_self">/llms.txt</a>.
  </p>
</template>

<style scoped>
.agent-note {
  margin: 0 0 24px;
  padding: 8px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.agent-note-label {
  margin-right: 6px;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}
.agent-note a {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}
</style>
