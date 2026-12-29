# One valley clock, two delayed screens

[Three travellers at Lambing Hill](party-clock.md) · [Two loads at Bell Ferry](two-loads.md) · [Timing check](clock-delay.mjs)

The room keeps time. Each screen shows the last state it received. The time
on a cart button estimates arrival if that request starts now. When the host
accepts the request, the fare and duration match the quote. The clock can
advance while the message travels.

On Hearth seed 43 both travellers sprinted to Bell Ferry and back to
the edge of Greywood. The rider pressed the cart button the first time
their screen showed **09:00**. The button read **09:09** on every run.

| Rider / friend delay, ms each way | Server accepted at tick | Booked arrival | Actual landing tick | Largest difference between displayed clocks | Paired readings checked |
| --- | ---: | --- | ---: | ---: | ---: |
| 0 / 0 | 250 | 09:09 | 290 | 0 min | 31 |
| 20 / 120 | 250 | 09:09 | 290 | 1 min | 31 |
| 120 / 20 | 254 | 09:10 | 294 | 1 min | 33 |
| 120 / 20, 500 ms gap | 254 | 09:10 | 294 | 1 min | 31 |

Each cart journey occupied **40 ticks**. In all four cases the room
charged exactly one crown, taking the rider from 15 to 14. The friend
kept all 15. The saved world reopened with these balances at both
departure and arrival. Both clients received the same landing tick and every
published state arrived at the configured delay.

## When 09:09 becomes 09:10

In the third row the rider received tick 250 after 120 ms and pressed
the button immediately. By the time the room received the request,
240 ms had passed since it sent that frame. A tick takes 50 ms.
The server had advanced by four ticks. It still read 09:00. The next
40 ticks would now end at 09:10.

| Moment | Room | Rider | Friend |
| --- | --- | --- | --- |
| Press | 09:00 (252) | 09:00 (250) | 09:00 (252) |
| Room accepts | 09:00 (254) | 09:00 (252) | 09:00 (254) |
| Mid-ride sample | 09:03 (264) | 09:02 (261) | 09:03 (263) |
| Room lands cart | 09:10 (294) | 09:09 (291) | 09:10 (293) |
| 130 ms later | 09:11 (296) | 09:10 (294) | 09:11 (296) |
| Last published frame, messages drained | 09:12 (300) | 09:12 (300) | 09:12 (300) |

Both clients received the same arrival time of **09:10**. The friend received
the landing 20 ms after the room processed it. The rider received it
120 ms after. Even with zero transport delay the displayed time can
trail the host by a tick because the room may send a frame every second
tick. A displayed minute can change between those ticks.

## When the host misses a tick

The fourth run left a 500 ms gap between two updates. The next update
advanced five ticks (269 to 274). That is the maximum the host runs in
one update. The same 40-tick journey took 250 ms longer in real time. It still
landed at 09:10. During that run the rider's screen trailed the host by
up to two displayed minutes.

## Repeat the check

Run `node docs/research/exile-2.2/clock-delay.mjs` from the games root
on Node 26.12.0. The SHA-256 of stdout was
`8d247a909fe0aeacfdd75b04e7ed30e737d5b1eab6f2a8bb8905532732357c26`.
The harness uses [Valley](../../../workers/exile/src/index.mjs),
[RoomClient](../../../experiments/exile/frontier/room.js), the actual
[cart button](../../../experiments/exile/frontier/overland.js) and
[journal clock formatter](../../../experiments/exile/frontier/panels.js).
It uses the [client test](../../../workers/exile/test/client.test.mjs)
pattern for local storage and transport.

Messages arrived in order with a fixed delay in each direction. None were lost. The test reads text through a stand-in for the clock text and compares
both player views with the room at every published tick. It samples
screen differences every 10 ms from 500 ms into the run through its final
publication. It then drains the remaining messages with no further
server ticks. This verifies convergence on a common frame. Screens can
still differ during continued play. It excludes live network and device
timings, browser rendering, ad hoc input latency and Cloudflare scheduling.
