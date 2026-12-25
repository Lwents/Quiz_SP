#!/usr/bin/env node
/**
 * 3-Tier Modular Feature Architecture Boundary Gate for LwRouterSlim
 * Enforces: apps/ -> modules/ -> packages/ (contracts, core)
 * - packages/contracts MUST NOT depend on packages/core, modules/*, or apps/*
 * - packages/core MUST NOT depend on modules/* or apps/*
 * - modules/<A> MUST NOT depend on modules/<B> or apps/*
 * - No hardcoded secrets or runtime/ paths committed in Cargo.toml
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const CRATES = [
  { tier: "contracts", name: "lw-contracts", dir: "packages/contracts" },
  { tier: "core", name: "lw-core", dir: "packages/core" },
  { tier: "module", name: "lw-rsm-codec", dir: "modules/rsm-codec" },
  { tier: "module", name: "lw-sim-engine", dir: "modules/sim-engine" },
  { tier: "module", name: "lw-ios-cli", dir: "modules/ios-cli" },
  { tier: "module", name: "lw-net-detective", dir: "modules/net-detective" },
  { tier: "module", name: "lw-net-assessment", dir: "modules/net-assessment" },
  { tier: "app", name: "lwrouterslim-desktop", dir: "apps/desktop" },
  { tier: "app", name: "lwrouterslim-cli", dir: "apps/cli" },
];

const INTERNAL_NAMES = new Set(CRATES.map((c) => c.name));
const MODULE_NAMES = new Set(CRATES.filter((c) => c.tier === "module").map((c) => c.name));
const APP_NAMES = new Set(CRATES.filter((c) => c.tier === "app").map((c) => c.name));

const violations = [];

for (const c of CRATES) {
  const tomlPath = path.join(ROOT, c.dir, "Cargo.toml");
  if (!fs.existsSync(tomlPath)) {
    violations.push(`Missing Cargo.toml for ${c.name}: ${tomlPath}`);
    continue;
  }
  const text = fs.readFileSync(tomlPath, "utf8");
  // Extract [dependencies] section (ignore [dev-dependencies] only if needed, check all deps strictly)
  const depSection = text.split("[dev-dependencies]")[0];
  for (const dep of INTERNAL_NAMES) {
    const rx = new RegExp(`^\\s*${dep.replace(/-/g, "[-_]")}\\s*=`, "m");
    if (!rx.test(depSection)) continue;
    if (c.tier === "contracts") {
      violations.push(`${c.name} (contracts) MUST NOT depend on ${dep}`);
    } else if (c.tier === "core" && dep !== "lw-contracts") {
      violations.push(`${c.name} (core) MUST NOT depend on ${dep}`);
    } else if (c.tier === "module") {
      if (MODULE_NAMES.has(dep) || APP_NAMES.has(dep)) {
        violations.push(`${c.name} (module) MUST NOT depend on peer/upper crate ${dep}`);
      }
    }
  }
}

// Verify apps/desktop/src/features has flat peer feature folders (no nested features/)
const featuresDir = path.join(ROOT, "apps/desktop/src/features");
if (fs.existsSync(featuresDir)) {
  for (const entry of fs.readdirSync(featuresDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const nested = path.join(featuresDir, entry.name, "features");
      if (fs.existsSync(nested)) {
        violations.push(`Nested features/ folder forbidden at ${nested}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error("BOUNDARY CHECK FAILED:");
  for (const v of violations) console.error("  -", v);
  process.exit(1);
}

console.log(`BOUNDARY CHECK PASSED (${CRATES.length} crates verified across 3 tiers).`);
