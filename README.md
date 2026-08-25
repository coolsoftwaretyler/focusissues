# VoiceOver element walk breaks after an out-of-band `<Text>` update (iOS)

Minimal reproducer for a React Native / iOS accessibility bug: when a rendered
`<Text>`'s content is changed **out-of-band** — from a `setTimeout`, with no user
interaction in flight — VoiceOver's element walk is left in a stale state. The
next swipe-right sequence visits an extra element and reads the changed `Text`
with its **previous** content before eventually reading it correctly.

Updating the same `Text` **synchronously from a press handler** does not
reproduce it.

## Environment

| | |
|---|---|
| react-native | 0.87.0 |
| react | 19.2.3 |
| Architecture | New (Fabric), default for 0.87 |
| iOS | 26.1 simulator ("Standard iPhone"); originally seen on 26.x |
| Xcode | 26.6.0 |
| Screen reader | VoiceOver |

Originally observed on react-native 0.86.2 (Expo SDK 57) in a separate app;
reproduced here on a bare 0.87.0 community-CLI template.

## Run

```bash
npm install
(cd ios && bundle install && bundle exec pod install)
npm run ios
```

Then enable VoiceOver on the simulator: Settings → Accessibility → VoiceOver.

## Reproduce

The app has four sections. Each is a header, a hint, a button, and a status
`<Text>`. The **only** intended difference between them is what causes the status
text to change. No announcement APIs (`announceForAccessibility`,
`announceForAccessibilityWithOptions`) are used anywhere — this is purely about
the element walk.

For each section: focus the button, double-tap to activate, **wait for all speech
to finish**, then swipe right repeatedly and note what VoiceOver reads.

### A. Sync update — control, behaves correctly

Status changes synchronously inside `onPress`.

Walk: `Add item` → `1 item in cart` → next header. Correct.

### B. Timer update — BUG

Status changes to `Checking for new messages…` synchronously, then to
`2 new messages` from a 3s `setTimeout`.

**Expected walk** (after the timer has fired and speech has finished):

1. `Check messages`
2. `2 new messages`
3. next section header

**Actual walk:**

1. `Check messages`
2. `Checking for new messages…`  ← stale: the element displays `2 new messages`
3. `Check messages`              ← extra stop, cursor moves *backwards*
4. `2 new messages`              ← correct text, finally
5. next section header

### C. Timer update, single change — BUG

Identical to B except the status changes **exactly once** (no intermediate
state), still from a 3s `setTimeout`. Reproduces the same way, which rules out
"the text changed twice in quick succession" as the cause.

### D. Two taps, no timer — control

Produces the same two status changes as B, but the second is triggered by a
second user tap rather than a timer. The button's label is held constant so this
differs from B in exactly one respect: the update is user-initiated.

Tap once, walk, then tap again and walk. Both walks are clean, as in A.

## Why this looks like a framework bug rather than misuse

- Nothing in the app touches accessibility props on the changing `Text` — no
  `accessibilityLabel`, no `accessibilityLiveRegion`, no announcements.
- The button's accessibility identity is constant throughout (no `disabled` or
  `accessibilityState` toggling, which is a known separate source of VoiceOver
  disruption).
- The same delayed-update pattern implemented natively (UIKit and SwiftUI) does
  not exhibit it.
- The only variable that changes the outcome is whether the update originates
  from a user interaction or from a timer.

This suggests iOS accessibility state (element ordering and/or cached labels) is
not being invalidated for view updates that are not driven by an interaction.

## Hypotheses already eliminated

Tested in the original app; all still reproduce the bug:

1. **Stale `UIAccessibilityElement` label** — setting `accessibilityLabel`
   explicitly on the status `Text`, so the label is a prop rather than derived
   from mutated children. No change.
2. **Announcement queue interference** — waiting ~5 seconds after all speech
   finished before swiping. No change. (And this reproducer posts no
   announcements at all.)
3. **Two updates in quick succession** — see section C, a single update
   reproduces it.
4. **`disabled` / `accessibilityState` churn on the trigger button** — removed;
   the bug is independent of it.

## Suggested next diagnostic

Attach Accessibility Inspector (bundled in Xcode under
`Xcode.app/Contents/Applications/`) to the simulator and diff the
`UIAccessibilityElement` list for the section immediately before and after the
timer fires, to confirm whether the element list is stale, reordered, or
duplicated.
