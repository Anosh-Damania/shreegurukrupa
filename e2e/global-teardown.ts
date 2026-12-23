/**
 * Runs after the whole Playwright run. Tests clean up through the UI, but a crashed or
 * timed-out test can leave a uniquely-named fixture behind ("Atelier <stamp>", "Slug Guard
 * <stamp>", "Move Guard <stamp>", "E2E Edit/Link <stamp>" cards, "e2e-<stamp>.png" uploads).
 * Those names are stamped with a suffix that only this suite produces, so sweeping them is
 * safe and keeps the seeded database pristine without touching any hand-authored content.
 *
 * This is database hygiene only: it does not go through the app's cache invalidation, so
 * a swept fixture may still be visible from the cached public snapshot until the next CMS
 * mutation or the hourly ISR refresh. Tests themselves always clean up through the UI.
 */
import postgres from "postgres";
import { loadEnv } from "./env";

export default async function globalTeardown(): Promise<void> {
  loadEnv();
  const url = process.env.DATABASE_URL;
  if (!url) return;
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    const stamp = "[a-z0-9]{6,}";
    const trees = await sql<{ id: string; name: string }[]>`
      select id, name from trees
      where name ~ ${`^(Atelier|Slug Guard|Move Guard) ${stamp}`}
         or name ~ ${`^(Atelier|Slug Guard|Move Guard) ${stamp} Renamed$`}
    `;
    if (trees.length > 0) {
      const ids = trees.map((t) => t.id);
      await sql`delete from trees where id = any(${ids}::uuid[])`;
      console.log(`[e2e teardown] removed ${trees.length} leftover scratch collection(s)`);
    }
    const cards = await sql`delete from showcase_cards where title ~ ${`^E2E (Edit|Link) ${stamp}$`} returning id`;
    if (cards.length > 0) console.log(`[e2e teardown] removed ${cards.length} leftover card(s)`);
    const media = await sql`delete from media where filename ~ ${`^e2e-${stamp}\\.png$`} returning id`;
    if (media.length > 0) console.log(`[e2e teardown] removed ${media.length} leftover upload(s)`);
  } catch (err) {
    console.warn("[e2e teardown] skipped:", err instanceof Error ? err.message : err);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
