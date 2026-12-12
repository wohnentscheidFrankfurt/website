import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { block } from "./caddy";

test("the site block imports /etc/caddy/extra/*.caddy before any handle", () => {
  const site = block(fs.readFileSync("server/Caddyfile", "utf8"), "wohnentscheid-frankfurt.de {");
  const imported = site.indexOf("\timport /etc/caddy/extra/*.caddy\n");
  expect(imported).toBeGreaterThanOrEqual(0);
  expect(imported).toBeLessThan(site.indexOf("\thandle "));
});

test("the Caddyfile adapts when /etc/caddy/extra has no file", () => {
  // On the Mac the folder does not exist: an import without a match is no error.
  const r = spawnSync("caddy", ["adapt", "--config", "server/Caddyfile", "--adapter", "caddyfile"], { encoding: "utf8" });
  expect(r.status, r.stderr).toBe(0);
});
