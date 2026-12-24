# Release for Hermes: 2026-12-24 (districts, random city, rooftops, Fresh runs)

Message from the designer's project session to Hermes. **Deploy and report only: do not change code or implement anything.** Follow `docs/deploy.md`; this page only lists what is special about this release.

## What and why

- **Deploy `15a68bcd447c5da4a8dfcd2a05343f0668e35f57`** (master, PR #86). Check first that its CI run on master is green.
- By our notes the last deploy was `6c198bc` on 2026-12-09. New since: the assets feedback page (10.13), balance pass and random city (10.8, Epic 11), living rooftops (9.24) and Fresh runs (Epic 14: wave twists, difficulty levels, Screamer, Riot zombie, side objectives, Smart turret, sounds). If the VPS runs another version, say which in the report.
- **Two database migrations** run inside `deploy/deploy.sh`: `0011_asset_feedback` (new table) and `0012_run_difficulty` (new column on `run_results`, default 0). Expect `db_migrated`.
- `deploy/Caddyfile` changed: it now serves `/feedback`.
- Protocol 6 → 8: old browser tabs are told "A new version is out. Please reload."
- Saved runs are kept and migrated.

## Steps

1. Ask the designer for a quiet moment: a deploy ends any game in progress.
2. Take a database backup first: `deploy/backup.sh` (exit code 2 = dump made, no off-VPS copy: report it). Check `df -h /`.
3. `cd /root/topdown-shooter && git fetch origin && deploy/deploy.sh 15a68bcd447c5da4a8dfcd2a05343f0668e35f57`
   - If it fails: run the exact `deploy/rollback.sh …` command it prints, and report the logs. **Never print or paste secrets.**
4. Checks (report each result):
   - `https://hordes.sevend.io/api/health` → 200, and `docker compose -f deploy/docker-compose.yml ps`: `postgres` healthy, `server` and `web` up.
   - `/feedback` opens the assets feedback page, not the game.
   - Sound files in the image: `docker compose -f deploy/docker-compose.yml exec web sh -c 'find /srv -name "*.mp3" | wc -l'` (report the number; more than at the last release).
   - `tail -3 deploy/deploy-history.log`.
   - From this session automated calls to the site get a Cloudflare Access login page. If yours do too, check on `127.0.0.1:8080` instead and say so.

## Report back (to the designer)

The version before and after, the time, each check with its result, the backup's result, disk free, and anything unexpected with the last 50 log lines of `server`.
