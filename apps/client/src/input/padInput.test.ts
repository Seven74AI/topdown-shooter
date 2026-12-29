import { loadBalance, NEUTRAL_INPUT } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { FakeGamepad, PAD } from "./fakeGamepad";
import { GamepadReader } from "./gamepads";
import { PadInput } from "./padInput";

const cfg = loadBalance().controls.pad;

/** Story 17.3: 17.1's controller rule, one instance per TV seat, each reading its own controller. */
describe("PadInput: one controller's rule", () => {
  const setup = () => {
    const pads = new GamepadReader(cfg);
    const list = [new FakeGamepad(0), new FakeGamepad(1)];
    const seats = [new PadInput(pads, cfg.fireThreshold), new PadInput(pads, cfg.fireThreshold)];
    const outs = [{ ...NEUTRAL_INPUT }, { ...NEUTRAL_INPUT }];
    const frame = (): void => {
      pads.poll(list);
      seats.forEach((s, i) => {
        Object.assign(outs[i]!, NEUTRAL_INPUT);
        s.edges(i, outs[i]!);
        s.sticks(i, outs[i]!, null, false);
      });
    };
    return { list, seats, outs, frame };
  };

  it("two seats read two controllers: sticks, fire and the edge buttons never cross", () => {
    const { list, outs, frame } = setup();
    frame();
    list[0]!.left(1, 0);
    list[1]!.right(0, 1).press(PAD.rb);
    frame();
    expect(outs[0]).toMatchObject({ moveX: 1, moveY: 0, fire: false, swap: false });
    expect(outs[1]!.moveX).toBe(0);
    expect(outs[1]).toMatchObject({ fire: true, swap: true, aimX: 0, aimY: 1 });
    frame(); // the edge is once per press
    expect(outs[1]!.swap).toBe(false);
    list[0]!.press(PAD.lb);
    frame();
    expect([outs[0]!.consumable, outs[1]!.consumable]).toEqual([true, false]);
  });

  it("the ping (LT held, chips open) belongs to one seat: its stick picks a way and does not fire; the other seat fires on", () => {
    const { list, seats, outs, frame } = setup();
    seats[0]!.chipsOpen = true; // seat 1's plate shows the ping words while LT is held
    frame();
    list[0]!.press(PAD.lt);
    list[1]!.right(1, 0);
    frame();
    expect([seats[0]!.ping.held, seats[1]!.ping.held]).toEqual([true, false]);
    list[0]!.right(0, -1);
    frame();
    expect(seats[0]!.ping.dir).toBe(0);
    expect(seats[1]!.ping.dir).toBe(-1);
    expect([outs[0]!.fire, outs[1]!.fire]).toEqual([false, true]);
    frame();
    expect(seats[0]!.ping.dir).toBe(-1); // once per push
    // let go of LT with the stick still out: no shot until the stick came back
    list[0]!.release(PAD.lt);
    frame();
    expect(outs[0]!.fire).toBe(false);
    list[0]!.right(0, 0);
    frame();
    list[0]!.right(0, -1);
    frame();
    expect(outs[0]!.fire).toBe(true);
  });

  it("17.1's review fixes hold per seat: a stick already tilted when LT goes down picks nothing until it centred; without open chips LT leaves the aim alone", () => {
    const { list, seats, outs, frame } = setup();
    seats[0]!.chipsOpen = true;
    list[0]!.right(1, 0); // firing right
    frame();
    list[0]!.press(PAD.lt);
    frame();
    frame();
    expect(seats[0]!.ping.dir).toBe(-1); // H1: still tilted from the fight
    list[0]!.right(0, 0);
    frame();
    list[0]!.right(1, 0);
    frame();
    expect(seats[0]!.ping.dir).toBe(1);
    // M1: seat 2's chips are not open: LT changes nothing, it keeps firing
    list[1]!.right(0, 1);
    list[1]!.press(PAD.lt);
    frame();
    expect(outs[1]).toMatchObject({ fire: true, aimX: 0, aimY: 1 });
  });
});
