import { applyD1Migrations, env } from "cloudflare:test";

// The account database is made from migrations/, as a deployment makes it.
await applyD1Migrations(env.ACCOUNTS, env.TEST_MIGRATIONS);
