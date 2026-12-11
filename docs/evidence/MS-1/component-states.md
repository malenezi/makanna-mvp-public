# T-02-04 · State coverage of the basic components

Doc 10 §7 requires seven states for every component: default, hover, focus, disabled, loading, error and success, in both directions. This matrix shows where each state is captured. Every capture runs in Arabic (RTL) and English (LTR) with axe in the CI `ui` job.

✓ = captured in a visual baseline · n/a = not applicable by design (reason below)

| Component | Default | Hover | Focus | Active | Disabled | Loading | Error | Success |
|---|---|---|---|---|---|---|---|---|
| Button (primary, secondary, ghost, danger) | ✓ ButtonStates | ✓ interaction | ✓ interaction | ✓ interaction | ✓ ButtonStates | ✓ ButtonStates | n/a ¹ | n/a ¹ |
| Link | ✓ Buttons | ✓ interaction | ✓ interaction | ✓ interaction | n/a ² | n/a ² | n/a ¹ | n/a ¹ |
| Text field | ✓ TextFieldStates | ✓ interaction | ✓ interaction | — | ✓ | ✓ (lookup running) | ✓ | ✓ (lookup confirmed) |
| OTP input | ✓ OtpStates | ✓ interaction | ✓ interaction | — | ✓ | ✓ (verifying, boxes locked) | ✓ | ✓ |
| Combobox | ✓ ComboboxStates | ✓ interaction | ✓ interaction (list open) | — | ✓ | n/a ³ | ✓ | n/a ⁴ |
| Checkbox | ✓ ChoiceStates (unticked, ticked) | ✓ interaction | ✓ interaction | — | ✓ (both) | n/a ⁵ | ✓ | n/a ⁴ |
| Radio group | ✓ ChoiceStates | ✓ interaction | ✓ interaction | — | ✓ (option) | n/a ⁵ | ✓ | n/a ⁴ |
| Switch | ✓ ChoiceStates (off, on) | ✓ interaction | ✓ interaction | — | ✓ (both) | n/a ⁵ | n/a ⁴ | n/a ⁴ |

Interaction captures use a real pointer (hover, press) and the keyboard (focus, so `:focus-visible` applies as it does for users) on the `Primitives/Interaction targets` story. No state is faked with CSS classes. There are 54 interaction baselines (`packages/ui/visual/__snapshots__/interaction-*`).

1. Buttons and links start actions; they do not hold a validation result. Outcomes appear in an inline alert or toast (T-02-05).
2. A link that cannot be followed is not rendered as a link; it becomes text. Navigation has no loading state of its own; the destination shows its loading state.
3. Filtering is local (Arabic-normalized); there is nothing to wait for. A server-backed search would add a loading state when one is built.
4. A selection is its own confirmation; a separate success message would repeat it.
5. Choices apply instantly in the form; saving is a button action with its own loading state.

**Defects found and fixed while adding the states**
- Full-width inputs overflowed their field by padding plus border (no `box-sizing`), by about 26 px towards the inline end. Fixed with `box-sizing: border-box` on `.mk-input`; affected baselines updated.
- The danger button had no hover or active style; secondary and ghost had no active style; checkbox, radio and switch had no hover affordance. Added.
- In a loading LTR field inside an RTL page, the spinner overlapped the digits. The wrapper now follows the input's direction.

**New component props:** `TextField.success`, `TextField.loading`; `OtpInput.loadingText`, `OtpInput.success`; `Checkbox.error`; `RadioGroup.error`; `Combobox.disabled`. Unit tests: `primitives.test.tsx` › "state coverage (T-02-04)".

**Status:** In Review. The "n/a by design" decisions above need the technical partner's acceptance before T-02-04 is marked Completed.
