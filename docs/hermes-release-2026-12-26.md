# Release for Hermes: 2026-12-26 (eight new zombies, TV mode)

Message from the designer's project session to Hermes. **Deploy and report only: do not change code or implement anything.** Follow `docs/deploy.md`; this page only lists what is special about this release.

## What and why

- **Deploy `443564231d8718b5acba2bf60fd82f586429f78b`** (master, PR #111; its CI run on master is green, run 51935564880; it replaces `46ac1e00`, which lacked the TV's display. If `46ac1e00` is already deployed, deploy this one the same way). Master has only documents after it. Use this commit, not `origin/master`: more work may land meanwhile.
- By our notes the last deploy was `15a68bcd` on 2026-12-24. New since: Epic 15 (eight new zombies: Sleeper, Looter, Stalker, Firefighter, Lineman, Grabber, the Chained as a rope pair and as an owner with a dog; intro cards, sounds), Epic 16 (TV mode at `/tv`, not linked from the start screen), and a fix for a double tap on Upgrade. If the VPS runs another version, say which in the report.
- **No new database migration**, no change in `deploy/`, no new setting or secret.
- Protocol 8 → 20: old browser tabs are told "A new version is out. Please reload."
- Saved runs are kept and converted to a newer format (5 → 7) when they are loaded. **After a rollback** the older version can't read runs that were saved by the new one: say so in the report if you have to roll back.

## Steps

1. Ask the designer for a quiet moment: a deploy ends any game in progress.
2. Take a database backup first: `deploy/backup.sh` (exit code 2 = dump made, no off-VPS copy: report it). Check `df -h /`.
3. `cd /root/topdown-shooter && git fetch origin && deploy/deploy.sh 443564231d8718b5acba2bf60fd82f586429f78b`
   - If it fails: run the exact `deploy/rollback.sh …` command it prints, and report the logs. **Never print or paste secrets.**
4. Checks (report each result):
   - `https://hordes.sevend.io/api/health` → 200, and `docker compose -f deploy/docker-compose.yml ps`: `postgres` healthy, `server` and `web` up.
   - `/tv` answers 200 (it is the game's own page; a browser shows a QR code and a room code). `/feedback` still opens the assets feedback page.
   - Sound files in the image: `docker compose -f deploy/docker-compose.yml exec web sh -c 'find /srv -name "*.mp3" | wc -l'` (report the number; more than at the last release).
   - `docker stats --no-stream` once after the start: the memory of `server`.
   - `tail -3 deploy/deploy-history.log`.
   - If automated calls to the site get a Cloudflare page, check on `127.0.0.1:8080` instead and say so.

## Report back (to the designer)

The version before and after, the time, each check with its result, the backup's result, disk free, and anything unexpected with the last 50 log lines of `server`.
