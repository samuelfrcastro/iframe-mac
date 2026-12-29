// Chave desligada no hub: o daemon não abre o canal, espera e sai (o launchd relança).
// Hub avariado (503): abre o canal como sempre. Papa Grupos, erro 265.
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function correr(estado, ms) {
  let canal = 0;
  const hub = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(req) {
    if (new URL(req.url).pathname.startsWith("/realtime")) canal++;
    return new Response("{}", { status: estado });
  } });
  const home = mkdtempSync(join(tmpdir(), "daemon-"));
  const p = Bun.spawn([process.execPath, join(import.meta.dir, "iframe-mac.mjs")], {
    cwd: home,
    env: { PATH: process.env.PATH, HOME: home, SUPABASE_URL: `http://127.0.0.1:${hub.port}`, SUPABASE_SERVICE_ROLE_KEY: "velha",
      BRIDGE_SECRET: "x", BRIDGE_CHANNEL: "ensaio", BRIDGE_NOTIFY: "0", BRIDGE_REFUSED_WAIT_MS: String(ms - 1500) },
    stdout: "ignore", stderr: "ignore",
  });
  const codigo = await Promise.race([p.exited, new Promise((r) => setTimeout(() => r(null), ms))]);
  p.kill(); await p.exited; hub.stop(true); rmSync(home, { recursive: true, force: true });
  return { canal, codigo };
}

test.concurrent("401: nenhuma ligação ao canal, espera e sai com 1", async () => {
  expect(await correr(401, 6000)).toEqual({ canal: 0, codigo: 1 });
}, 15_000);
test.concurrent("503: continua a tentar o canal", async () => {
  const r = await correr(503, 6000);
  expect(r.canal).toBeGreaterThan(1);
  expect(r.codigo).toBe(null);
}, 15_000);
