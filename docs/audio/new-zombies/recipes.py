"""The sound proposals of the new zombies (Epic 15): moments, takes and their layers. mix.py renders them.
Layer: (freesound id, start s in the source, length s after the speed change, speed (< 1 = lower and slower), level dB, at s, high-pass Hz, low-pass Hz)."""
def L(i, start=0.0, dur=1.0, rate=1.0, db=0, at=0.0, hp=40, lp=0): return (i, start, dur, rate, db, at, hp, lp)
Z = [
 dict(id="sleeper", name="Sleeper", line="Lies among the bodies, one hand twitching. Gets up when you come close.", moments=[
  dict(id="SL1", name="The hand twitches", when="Now and then while it lies there. Quiet on purpose: a hint for people who listen.", level=-14, takes=[
   ("A", "Two small splashes in the puddle", [L(841834, 0, .4, 1.0), L(841834, 0, .4, 1.15, -8, .34)]),
   ("B", "A wet slap on the road", [L(495117, 0, .45, .9, 0, 0, 40, 3500), L(841834, 0, .4, .9, -6, .05), L(495117, 0, .3, 1.1, -10, .36, 40, 3500)])]),
  dict(id="SL2", name="It gets up", when="When you come within 2.5 m. The scare: 1 second.", level=-4, takes=[
   ("A", "A creature's gasp, water running off", [L(542007, .05, 1.2, 1.2, 0, 0, 260), L(398032, 0, 1.0, .9, -9, .1)]),
   ("B", "Bones cracking, then a low roar", [L(578874, 0, .6, .9, -2), L(537883, .1, 1.2, .85, 0, .15), L(398032, 0, .9, .8, -12, .1)])])]),
 dict(id="looter", name="Looter", line="Grabs the money of your kills and runs. Never attacks.", moments=[
  dict(id="LO1", name="It steals your cash", when="Each time a kill's money flies to it. You must notice this in a crowd.", level=-6, takes=[
   ("A", "Banknotes counted fast", [L(178097, .35, .75, 1.15, 0, 0, 300)]),
   ("B", "Paper grabbed, coins clinking", [L(767614, 3.3, .6, 1.2, 0, 0, 200), L(395824, .35, .7, 1.1, -4, .12)])]),
  dict(id="LO2", name="It runs away", when="While it flees: up to 12 s, repeated, so you can follow it by ear.", level=-6, takes=[
   ("A", "An imp's laugh over jingling keys", [L(205751, 0, 1.2, .8), L(611285, .7, 2.6, 1.0, -7, 0, 500)]),
   ("B", "A goblin's cackle over loose coins", [L(202096, .4, 2.0, .85), L(184372, .5, 2.6, 1.0, -8, 0, 300)])]),
  dict(id="LO3", name="You got your money back", when="When it dies before it escapes. The happy sound.", level=-4, takes=[
   ("A", "Cash register and spilling coins", [L(209578, .05, 1.2, 1.0, -2), L(395824, .3, 1.3, 1.0, 0, .15)]),
   ("B", "Coins only, bouncing on the road", [L(211447, 1.45, 1.4, 1.0), L(395824, .3, 1.1, .9, -5, .05)])])]),
 dict(id="stalker", name="Stalker", line="Frozen while somebody faces it. Runs when nobody does.", moments=[
  dict(id="ST1", name="It freezes", when="The moment you turn to face it. Short and dry, so you know it worked.", level=-6, takes=[
   ("A", "Neck and joints locking", [L(134025, .6, .5, 1.0), L(621977, 0, .7, .9, -5, .1)]),
   ("B", "One bone crack on a dark sting", [L(578874, 0, .5, .85), L(578379, .08, 1.1, .8, -3, 0, 40, 2500)])]),
  dict(id="ST2", name="It runs at you", when="While nobody faces it. The warning to turn round.", level=-3, takes=[
   ("A", "Fast bare feet on wet tiles", [L(51148, 1.0, 2.6, 1.3, 0, 0, 80)]),
   ("B", "Feet splashing, with a rising breath", [L(861369, .4, 2.6, 1.35, 0, 0, 80), L(338344, 1.6, 2.4, 1.2, -4, .1)])]),
  dict(id="ST3", name="It stands there", when="Now and then while frozen, close to you.", level=-12, takes=[
   ("A", "A dry, close breath", [L(368615, .05, 1.6, .85)]),
   ("B", "A long cold breath", [L(338344, 1.0, 3.0, .9)])])]),
 dict(id="firefighter", name="Firefighter", line="Immune to fire, and puts out the flames around it.", moments=[
  dict(id="FF1", name="It breathes in its mask", when="Now and then as it walks. This is how you know it is there.", level=-8, takes=[
   ("A", "Heavy breath in a gas mask", [L(256519, 3.3, 3.6, .85, 0, 0, 90)]),
   ("B", "Thin, broken air supply", [L(571004, 2.0, 3.4, .85, 0, 0, 120), L(178566, 0, 2.6, .8, -9, .4, 200)])]),
  dict(id="FF2", name="It puts your fire out", when="When flames near it go out.", level=-5, takes=[
   ("A", "A burst of extinguisher", [L(642961, 0, .85, .9)]),
   ("B", "A long wet sizzle", [L(155660, 0, 1.0, .7, 0), L(676003, 1.95, 1.4, 1.0, -5, .05)])])]),
 dict(id="lineman", name="Lineman", line="Switches off turrets and floodlights within 4 m.", moments=[
  dict(id="LM1", name="Its hum", when="All the time while it is near: louder as it comes closer.", level=-10, takes=[
   ("A", "A deep transformer buzz with crackles", [L(677736, 4, 4.0, 1.0, 0, 0, 110), L(449013, 7.0, 4.0, 1.0, -10, 0, 1500)]),
   ("B", "Thin, sizzling power line", [L(760860, 8, 4.0, 1.0, 0, 0, 80), L(222676, 2, 4.0, 1.0, -9)])]),
  dict(id="LM2", name="Your turret dies", when="The moment a machine switches off. You must know this without looking.", level=-2, takes=[
   ("A", "Short circuit, then the motor winds down", [L(881276, 0, .6, 1.0, -2), L(159399, 0, 1.6, .85, 0, .12)]),
   ("B", "One hard zap, then a deep drop", [L(512471, 0, .25, .9), L(853286, .1, .7, 1.0, -5, .05), L(443465, 0, 1.5, .8, 2, .15)])]),
  dict(id="LM3", name="It hits you", when="Its strike: the spark between the gloves.", level=-4, takes=[
   ("A", "A fat electric hit", [L(657818, 0, .6, .9), L(495118, 0, .4, .8, -8)]),
   ("B", "A dry stun-gun snap", [L(136542, 0, .55, 1.0), L(399183, .08, .5, .8, -5, 0)])])]),
 dict(id="grabber", name="Grabber", line="Opens its arms, then holds you until a friend kills it.", moments=[
  dict(id="GR1", name="The warning", when="0.8 s, arms opening. Step back when you hear it. The end is the snatch.", level=-3, takes=[
   ("A", "Joints popping under a rising snarl", [L(395424, .1, .8, 1.0, -6), L(204611, .25, .82, .85, 0, 0)]),
   ("B", "Skin stretching, a low growl", [L(676988, 0, .8, .8, -4), L(676479, .7, .82, .9, 0, 0)])]),
  dict(id="GR2", name="It grabs you", when="The snatch lands.", level=-2, takes=[
   ("A", "Whoosh and a wet clamp", [L(60004, 0, .4, .8, -4), L(495118, 0, .6, .75, 0, .1)]),
   ("B", "Whoosh and a heavy body hit", [L(389590, 0, .3, .8, -4), L(399183, .08, .6, .75, 0, .1), L(532140, 0, .5, 1.2, -6, .1)])]),
  dict(id="GR3", name="It holds you", when="Repeated while you are held: up to 5 s.", level=-7, takes=[
   ("A", "Squeezed leather and wet snarling", [L(715404, .3, 3.0, .8), L(454624, 3.4, 3.0, .9, 2, 0, 200)]),
   ("B", "Tendons stretching over a slow growl", [L(676986, .2, 3.0, .75, 0, 0, 100), L(803939, .3, 3.0, .85, -4)])])]),
 dict(id="chained", name="The Chained", line="Two bodies on one line. Kill one and the other goes berserk.", moments=[
  dict(id="CH1", name="The line goes tight", when="They spread out around you. The warning before it sweeps you.", level=-6, takes=[
   ("A", "Old rope creaking under load", [L(664929, 2.0, 1.4, .85), L(624485, 2.75, .4, .9, -6, 1.0)]),
   ("B", "Metal wire straining", [L(861827, .3, 1.4, .8), L(624485, 2.75, .4, .9, -6, 1.0)])]),
  dict(id="CH2", name="The line hits you", when="It knocks you 1 m.", level=-2, takes=[
   ("A", "A whip crack", [L(529925, 0, .5, .85), L(495118, 0, .4, .8, -9, .1)]),
   ("B", "A lower crack with a body hit", [L(615761, 0, .6, .7), L(399183, .08, .6, .7, -3, .08)])]),
  dict(id="CH3", name="A person goes berserk", when="The partner just died: 0.5 s of warning, then it runs.", level=-1, takes=[
   ("A", "A raw, torn zombie scream", [L(195136, .15, 1.6, .85)]),
   ("B", "A monster's screech", [L(416049, .2, 1.7, .75)])]),
  dict(id="CH4", name="The dog goes berserk", when="Its owner just died: a howl, then it runs at you.", level=-1, takes=[
   ("A", "A deep wolf howl into a snarl", [L(398430, .85, 1.3, 1.15), L(190595, 2.0, 1.1, .9, 0, 1.0)]),
   ("B", "A hound's cry into a growl", [L(155322, .2, 1.0, .75), L(823544, 5.3, 1.3, .8, 0, .95)])]),
  dict(id="CH5", name="The dog growls", when="Now and then as the pair walks.", level=-9, takes=[
   ("A", "A big dog, low and close", [L(372531, 0, 1.6, .7, 0, 0, 150)]),
   ("B", "A rougher, uneven growl", [L(372536, .9, 1.7, .6)])])])]

# The designer's picks (2026-12-24). A moment without one goes back on the page with the REDO takes only.
PICKS = dict(SL1="", SL2="B", LO1="B", LO2="B", LO3="AB", ST1="A", ST2="A", ST3="A", FF1="B", FF2="B", LM1="A", LM2="B", LM3="B",
  GR1="B", GR2="A", GR3="B", CH1="", CH2="", CH3="B", CH4="A", CH5="A")
# Round 2: other ideas, not variations of the rejected A and B.
REDO = dict(
  SL1=[("C", "Fingernails scraping the road", [L(844109, .45, .35, .9, 0, 0, 200, 7000), L(844109, 2.0, .4, .85, -3, .42, 200, 7000)]),
   ("D", "Finger bones clicking, one after another", [L(477640, 0, .2, .8), L(444376, .05, .25, .9, -4, .2), L(477640, 0, .2, .95, -5, .36)]),
   ("E", "A wet rattle deep in the throat", [L(476437, .25, .8, .75, 0, 0, 120, 4000)]),
   ("F", "A wet sleeve dragging over grit", [L(494789, .05, .45, .85, 0, 0, 120), L(828864, 0, .5, .8, -5, .1, 150, 7000)])],
  CH1=[("C", "Rope stretching, then it snaps straight", [L(391946, 1.6, .9, .85, -3, 0, 120), L(344653, .08, .3, .85, 0, .85)]),
   ("D", "A chain dragged up tight", [L(405417, .1, .9, .9, 0, 0, 120), L(841403, 0, .3, .8, -4, .8)]),
   ("E", "Leash clasp rattling, then a hard tug", [L(536737, .1, .7, .8, -3), L(611282, .1, .6, .8, 0, .45)]),
   ("F", "A long rising creak, about to break", [L(676988, 0, 1.2, .8, 0, 0, 120), L(676988, .5, .5, 1.1, -4, .85, 120)])],
  CH2=[("C", "A fast swing, then a heavy body hit", [L(389590, 0, .25, .8, -4), L(434873, .15, .8, .9, 0, .12, 70)]),
   ("D", "A chain slamming into you", [L(340534, .05, .35, .75), L(629977, 0, .4, .8, -1, .02), L(841404, .2, .5, .9, -9, .1)]),
   ("E", "A thick rope slapping your chest", [L(344653, .08, .35, .65), L(344402, .2, .6, .85, -2, .02, 70)]),
   ("F", "You are thrown down on the road", [L(389590, 0, .25, .9, -5), L(504626, .3, 1.0, 1.0, 0, .1, 70)])])
for z in Z:
  for m in z["moments"]: m["takes"] += REDO.get(m["id"], [])
