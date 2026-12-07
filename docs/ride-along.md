# Ride along

For riders who cannot hear the announcements, or cannot see the displays through a crowd: the next
stop in large type, a full-screen notice and a buzz one stop before theirs and again as the train
runs in. It works where there is no GPS and no network, from the phone's accelerometer and the
plan the app already has. **A trial**: the logic is checked, the sensor thresholds are not yet tuned
on real rides (see "What is and is not shown").

Plan a trip, then **Ride along** in the trip sheet.

## How it knows where the train is

| Part | File | What it does |
|---|---|---|
| Motion | `src/core/motion.ts` | Twice a second, from the accelerometer: *still* (a stopped train feels like a platform), *riding* (a moving train shakes the phone across 3–20 Hz), *walking* (a hard swing near 2 Hz). The shake is compared with the quietest level this phone has shown in this hand. A change is dated to when it began, not to when the detector became sure. |
| The ride | `src/core/ride.ts` | Places each stand of the train by the time it has spent moving since the rider boarded, against the plan's running times stretched by this ride's own pace (learned stand by stand). A stand when the next station is due is that station; one far too early is a hold at a signal; when a stand was missed, the time on the move says how many stations went by. A stand taken for a station that turns out to have been a hold is put right at the next one, and an alert given on it is taken back ("Not yet"). |
| The phone | `src/core/sensors.ts` | Accelerometer, GPS, keeping the screen on, the buzz. Nothing is sent anywhere. |
| The screen | `src/components/RideAlong.tsx` | Large type; the stops around the train, each of which can be tapped to say "the train is here"; what the position rests on, and a plain warning when it is only the clock. |

Running times: the app's own are whole minutes a hop, too coarse to tell a station from a signal.
Each hop is timed from its length (0.8 m/s² up to about 60 km/h and down again; the RRTS at 160),
and on a ride of four hops or more the hops are stretched together to the app's total for the ride.

What settles the position, strongest first: the rider's tap, a good GPS fix beside a station (most
Indian metro is on viaduct, where GPS works), a stand seen by the sensor that fits the plan, and
last the clock alone, which the screen says in so many words.

## What a phone allows

| | Android (browser) | iPhone (browser) | Android app (`metro-android`) |
|---|---|---|---|
| Motion sensor | yes, without asking | yes, after one tap on "Start" | yes |
| With the screen off or the page hidden | no | no | not yet: needs a foreground service in the app |
| Buzz | yes | **no** (the browser has none): the screen flashes instead | yes (the app already holds the permission); to be checked on a phone |
| GPS | asks once | asks once | asks once |

So in a browser the ride screen must stay open; it keeps the screen on while it shows.

## Trying it at a desk

`/chennai?from=guindy&to=egmore&ridefake=40` rides the plan with a made-up accelerometer
(`src/core/ridesim.ts`) forty times faster than life. It proves the screen and the path through the
code, nothing about real trains.

## Recording a ride, and tuning from it

On the ride screen, **Record this ride**. Three buttons appear: tap **Doors open at a station** each
time the train stands at a platform, **Train moving** as it pulls away, **Stopped, not at a
station** for a hold. **Save recording** downloads `ride-<city>-<time>.json`: the raw accelerometer
(about 60 readings a second, roughly 1 MB every ten minutes), your marks, and the plan. It contains
no position and nothing leaves the phone unless you send the file.

    npx tsx scripts/ride_eval.ts ride-*.json
    npx tsx scripts/ride_eval.ts ride-*.json vibMin=0.08 ratio=3

prints how many marks the detector matched and how far off in time, and how strong the shake was
standing and moving: the thresholds in `DEFAULTS` (`src/core/motion.ts`) belong between the two.
Wanted first: a few rides each on an underground and an elevated stretch, phone in the hand and in
a pocket, in Delhi and Chennai; then one line in each other city, because rolling stock differs.

## What is and is not shown

`npx tsx scripts/ride_check.mts` (all simulated):

- the detector tells a made-up ride, walk and stand apart, each within 8 s;
- set cases for the tracker: a hold in the tunnel, a missed stand, no sensor, GPS, the rider's tap,
  an escalator on the way to a second train;
- every open stretch of every line in all 18 cities end to end both ways, and 25 other trips a city
  (515 trips, 10 rides each), ridden by trains 20% faster to 30% slower than planned, with a stand
  at a signal on 8 hops in 100 and 5 station stands in 100 not seen by the sensor.

| 7,040 trains, 49,708 station stands seen | sensor + plan | clock alone, told the moment each train leaves |
|---|---|---|
| station shown right 6 s after the train stands there | 97.0% | 51.8% |
| "get off" in time / too early / too late or never | 97.7% / 2.1% / 0.2% | 53.6% / 30.9% / 15.5% |
| seconds off in showing an arrival, median / 9 in 10 | 1 / 3 | 68 / 343 |
| trains on which an alert came early and was taken back ("Not yet") | 6.6% | — |

With holds and missed stands at 2 in 100 each: 98.9% right, "get off" too early on 0.5% of trains.

**Not shown:** that a real phone on a real train gives the changes the simulation assumes. The
thresholds are first values from the physics. Timing alone cannot tell a hold late in a hop from
the station; GPS, the rider's tap and tuned thresholds are what make up for it. Until rides are
recorded the feature is marked "Trial" and tells the rider to check the station signs.

## Not built yet

- The Android app: sensing with the screen off (a foreground service) and the buzz from native code.
- The rider's own train on the map (the tracker already gives the hop and how far along it).
- Sharing a rider's stand times so that everyone's train positions improve: phones would have to
  send ride data to a server, which is a privacy decision and a server change. Nothing is sent today.
- The strings are in English, Tamil and Hindi (the Tamil and Hindi want a native reader's check);
  the other ten languages fall back to English.
