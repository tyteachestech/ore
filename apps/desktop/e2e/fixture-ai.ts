import { join } from "node:path";

// Automated journeys always use local answers, including after a real-AI rehearsal (F-new-journey-vendor).
export const fixtureAI = {
  ORE_MOCK_AI: join(import.meta.dir, "ai"),
  ORE_MOCK_DELAY: "50",
  ORE_MOCK_ENRICH: "",
  ORE_MOCK_REAL_AI: "",
  ORE_MOCK_TABLES: join(import.meta.dir, "../../../packages/core/test/fixtures/intake/files/tables.pdf"),
};
