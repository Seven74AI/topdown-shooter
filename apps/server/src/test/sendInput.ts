import { BYTES, INPUT_BYTES, encodeInput, type PlayerInput } from "@topdown/shared";

/** Story 8.11: what the phone sends for one input (the binary `BYTES.INPUT`), for room tests. `ackTick`: the newest tick it had received. */
export function sendInput(room: { sendBytes(type: number, bytes: Uint8Array): void }, input: PlayerInput, ackTick = -1): void {
  const bytes = new Uint8Array(INPUT_BYTES);
  encodeInput(input, bytes, ackTick);
  room.sendBytes(BYTES.INPUT, bytes);
}
