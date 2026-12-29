# Sprint change proposal: controllers replace the phones on the TV (2026-12-29)

**Trigger:** the designer, 2026-12-29, after TV mode went live: "I think we can remove the tv with mobile connected. Because there are way too much lag. But it could work with controllers. The only problem I see, is how player can use their own account when playing on a single TV".
**Mode:** batch. **Scope:** moderate (a new epic; part of Epic 16 is removed). **Status: APPROVED 2026-12-29** by the designer's picks: "Controllers: TV A, SC C, FR A, AC A, RM A, GU A, KB A. But for SC it want SCB and SCC".
**Picks page:** `docs/controllers/index.html` (claude.ai/artifact/P65cWjRCWdTW2orxZFHYAk). Earlier idea: `_bmad-output/forge/controller-support/` on branch `claude/lucid-lamport-r1st1y` (a controller paired to a phone; now Story 17.7).

## 1. Issue summary

With a phone as the controller, a thumb's move goes over Wi-Fi to the server and back to the TV before the survivor moves (16.1 measured 87 ms on a simulated 50 ms line; the designer found it far too slow in real use). A controller is read by the TV's own computer, so the TV can move that survivor at once, as a phone does for its own survivor today. What is lost with the phone is the login: this proposal adds a sign-in by scan.

| # | Finding | Where | Effect |
| --- | --- | --- | --- |
| C1 | No gamepad code exists | `apps/client/src/input/` | New input source next to touch and keyboard (17.1) |
| C2 | Building without a pointer exists for the keyboard | Story 5.23 | Reused by the controller (17.2) |
| C3 | A room seat is one connection with one identity; the TV is a screen seat with no survivor | `RunRoom.ts`, Story 16.2 | Several player seats must come from the TV's computer. Simplest: the TV page joins once per controller, each with its own identity; 17.3 decides and writes the ADR |
| C4 | The TV predicts survivors from inputs the server forwards | Story 16.4 | The inputs are now local: the same prediction, without the wait |
| C5 | Accounts have passwords, device tokens and a cookie | Story 7.6 | A one-use link ticket lets a signed-in phone give a TV seat a play-only token (17.5) |
| C6 | The phone controller, its shop and building, and input forwarding | Stories 16.3, 16.7, 16.2 | Removed once the controllers work (17.6) |

## 2. Impact

- **Epic 16:** 16.9 is closed by the designer's finding (too much lag with phones). The split, darkness per view, display, sound, whole run and resume are kept.
- **New Epic 17** (`epics.md`): 8 stories. Protocol bumps restart Epic 13's 14-day gate.
- **Epic 10 (10.9, v1):** the friend-group game nights can use the TV once 17.8 is done.
- **GDD and architecture:** mode and platform lines and ADR-08 change in 17.3 and 17.6.
- **Balance:** no fight numbers change (FR A keeps the touch fire rule). New control numbers: dead zones, thresholds, rumble.

## 3. Risks

- Four Bluetooth controllers at once on the designer's computer: not checked.
- Controller support differs by browser (rumble, button layouts of less common pads): Xbox and PlayStation pads on Chrome and Edge first.
- 17.7 can only be judged on real phones (does the keyboard open from a controller press).
- A remembered name on a TV lets anyone there play as that person: limited to playing, no spending.
