declare namespace Cloudflare {
  interface Env {
    ACCOUNTS: D1Database;
    FILES: R2Bucket;
    TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
    HOST_TEST: DurableObjectNamespace<import("./worker.js").HostTestObject>;
    WORKSPACES: DurableObjectNamespace<import("./worker.js").WorkspaceObject>;
    AGENTS: DurableObjectNamespace<import("./worker.js").TestAgentObject>;
    CONTAINER_COUNT: DurableObjectNamespace<import("../src/container-count.js").ContainerCountObject>;
    CONTAINER_CEILING: string;
    CONVERSATION_BOXES: DurableObjectNamespace<import("./worker.js").TestConversationBoxObject>;
    CHAT_CONTAINERS: string;
    VAULT_KEY: string;
    CAPPED_WORKSPACES: DurableObjectNamespace<import("./worker.js").CappedWorkspaceObject>;
    CEILING_WORKSPACES: DurableObjectNamespace<import("./worker.js").CeilingWorkspaceObject>;
  }
}
