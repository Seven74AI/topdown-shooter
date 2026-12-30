# Release for Hermes: 2026-12-30 (controllers)

Message from the designer's project session to Hermes. **Deploy and report only: do not change code or implement anything.** Follow `docs/deploy.md`; this page only lists what is special about this release.

## What and why

- **Deploy `b4d3778bc3c1b3cea10213a62b18ba20883a34f8`** (master, PR #124). Check first that its CI run on master is green (run 52702583505). Use this commit, not `origin/master`: more work may land meanwhile.
- By our notes the last deploy was `909198ad` on 2026-12-26. New since: Epic 17, controllers. PlayStation and Xbox controllers work in a fight, in the menus, the shop and building; on the TV page (`/tv`) up to 4 controllers plugged into the TV's computer are the players; a player signs in on the TV by scanning a code with a phone; phones are no longer the TV's controllers. If the VPS runs another version, say which in the report.
- **One new database migration: `0013_tv_tokens`** (a new table, nothing existing is changed). It is applied at server start like the others. No change in `deploy/`, no new setting or secret.
- Protocol 20 → 21: old browser tabs are told "A new version is out. Please reload."
- Sign-in codes shown on a TV live in the server's memory for 2 minutes: a deploy drops the ones on screen, never a signed-in TV.
- **After a rollback** to `909198ad`: the `tv_tokens` table stays (the older version ignores it); TVs signed in with the new version have to sign in again after the next deploy. Say so in the report if you have to roll back.

## Steps

1. Ask the designer for a quiet moment: a deploy ends any game in progress.
2. Take a database backup first: `deploy/backup.sh` (exit code 2 = dump made, no off-VPS copy: report it). Check `df -h /`.
3. `cd /root/topdown-shooter && git fetch origin && deploy/deploy.sh b4d3778bc3c1b3cea10213a62b18ba20883a34f8`
   - If it fails: run the exact `deploy/rollback.sh …` command it prints, and report the logs. **Never print or paste secrets.**
4. Checks (report each result):
   - `https://hordes.sevend.io/api/health` → 200, and `docker compose -f deploy/docker-compose.yml ps`: `postgres` healthy, `server` and `web` up.
   - The migration ran: the server's start log has no migration error, and `docker compose -f deploy/docker-compose.yml exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c '\dt tv_tokens'` lists the table (use the stack's own user and database names; do not print passwords).
   - `/tv` and `/tv-link/test` answer 200 (both are the game's own page). `/feedback` still opens the assets feedback page.
   - `docker stats --no-stream` once after the start: the memory of `server`.
   - `tail -3 deploy/deploy-history.log`.
   - If automated calls to the site get a Cloudflare page, check on `127.0.0.1:8080` instead and say so.

## Report back (to the designer)

The version before and after, the time, each check with its result, the backup's result, disk free, and anything unexpected with the last 50 log lines of `server`.
