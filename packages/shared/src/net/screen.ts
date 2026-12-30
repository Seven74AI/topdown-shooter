import { INPUT_ACK_MASK } from "./input";

/**
 * Story 16.2 (ADR-08): the small binary message of a TV room (its second one, a controller's input forwarded to the TV,
 * went with the phone controllers: Story 17.6).
 *
 * `BYTES.SCREEN_REPORT` (TV → server, once per 50 ms step): the tick the TV draws, and the same line measurement the
 * phones send with their inputs (Story 8.13). 10 bytes:
 *
 *   [0]    format (`SCREEN_REPORT_FORMAT`; anything else is refused)
 *   [1..4] drawn tick in hundredths + 1, u32 little-endian (0 = none yet; above 2³¹ + 1 is refused)
 *   [5]    1 = bytes 6–9 hold an ack, else 0 (any other value is refused)
 *   [6..7] the newest server tick received, its low 16 bits (0 without an ack)
 *   [8..9] the TV's clock when it sent this (ms, low 16 bits; 0 without an ack)
 *
 * Integers only, so there is no NaN or infinity to send; the room refuses a tick from the future or an older one.
 */
export const SCREEN_REPORT_BYTES = 10;
export const SCREEN_REPORT_FORMAT = 1;
const VIEW_TICK_MAX = 2 ** 31;

export interface ScreenReport {
  /** The tick the TV draws, in hundredths (`PlayerInput.viewTick`'s unit), or −1 for none. */
  viewTick: number;
  /** Low 16 bits of the newest server tick received, or −1 (`ackTickFrom` gives the tick). */
  ack: number;
  /** Low 16 bits of the send time (ms), or −1 without an ack. */
  sendMs: number;
}

/** Writes a report into `out` (≥ SCREEN_REPORT_BYTES; nothing is allocated). */
export function encodeScreenReport(viewTick: number, ackTick: number, sendMs: number, out: Uint8Array): number {
  out[0] = SCREEN_REPORT_FORMAT;
  const vt = Math.trunc(viewTick);
  const v = vt >= 0 ? Math.min(vt, VIEW_TICK_MAX) + 1 : 0; // NaN and −1: none
  out[1] = v & 0xff;
  out[2] = (v >>> 8) & 0xff;
  out[3] = (v >>> 16) & 0xff;
  out[4] = (v >>> 24) & 0xff;
  const ack = Math.trunc(ackTick);
  const has = ack >= 0;
  const low = has ? ack & INPUT_ACK_MASK : 0;
  const sent = Math.floor(sendMs);
  const sentLow = has && sent === sent ? sent & INPUT_ACK_MASK : 0;
  out[5] = has ? 1 : 0;
  out[6] = low & 0xff;
  out[7] = low >>> 8;
  out[8] = sentLow & 0xff;
  out[9] = sentLow >>> 8;
  return SCREEN_REPORT_BYTES;
}

/** Reads a report into `out` (reused); false for anything that isn't exactly one. */
export function decodeScreenReport(b: Uint8Array, out: ScreenReport): boolean {
  if (b.length !== SCREEN_REPORT_BYTES || b[0] !== SCREEN_REPORT_FORMAT) return false;
  const v = ((b[1] as number) | ((b[2] as number) << 8) | ((b[3] as number) << 16) | ((b[4] as number) << 24)) >>> 0;
  if (v > VIEW_TICK_MAX + 1) return false;
  const has = b[5] as number;
  if (has > 1) return false;
  const low = (b[6] as number) | ((b[7] as number) << 8);
  const sent = (b[8] as number) | ((b[9] as number) << 8);
  if (has === 0 && (low !== 0 || sent !== 0)) return false;
  out.viewTick = v - 1;
  out.ack = has === 1 ? low : -1;
  out.sendMs = has === 1 ? sent : -1;
  return true;
}
