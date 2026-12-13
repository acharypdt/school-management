# Flutter UI details

Widget-level rules that decide whether a Flutter screen feels finished. Read this while building or reviewing any Flutter screen, form or list. Each rule is small; together they are the difference between a demo and an app.

## Lists and scrolling

- **Do not wrap a scrolling list in `SafeArea`.** It stops the content above the system bar instead of letting it scroll under. Add bottom spacing as the last item or as the list's bottom padding, sized from `MediaQuery.viewPaddingOf(context).bottom` with a sensible minimum (16).
- **A page with a horizontal list keeps its page padding off the scroll view.** Leave the page edge to edge, give each section its own horizontal padding, and put the horizontal padding inside the horizontal list so items scroll to the edge.
- **Wrap every vertical scroll view in `Scrollbar`.** If the list owns a `ScrollController`, pass the same controller to both.
- **If a page gives its list its own `ScrollController`, wrap the `Scaffold` in `PrimaryScrollController` with that controller**, or the iOS status-bar tap-to-top stops working.
- **Long lists use `.builder` constructors**, never a `Column` of children inside a `SingleChildScrollView`.
- Bottom sheets and dialogs inside a scrolling page: close the keyboard first with `FocusManager.instance.primaryFocus?.unfocus()`.

## Text fields

- **`keyboardType` and `autofillHints` on every field**, matched to what it collects: email (`emailAddress` + `AutofillHints.email`), phone (`phone` + `telephoneNumber`), name (`name` + `name` / `givenName` / `familyName`), address (`streetAddress` + `fullStreetAddress`), URL (`url` + `url`), SMS code (`number` + `oneTimeCode`), quantity (`number`, no hint), money (`numberWithOptions(decimal: true)`, no hint). Skip `keyboardType` on multi-line fields.
- **`textInputAction` on every field in a form**: `next` for all but the last, `done` on the last, which submits from `onFieldSubmitted` using the same method as the button. Leave multi-line fields alone.
- **`keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag`** on a scrolling form or search page. Not on a chat screen.
- **`autocorrect: false`** on names, emails, usernames, promo codes, tracking numbers and IBANs. Do not also set `enableSuggestions: false`: on Android that turns the field into a password field.
- **Name fields should make wrong input impossible**, not just report it after submit: deny digits, a leading space and double spaces, cap the length (50), use `TextCapitalization.words` and `trim()` on save. Never restrict to `a-z` — that blocks é, ş, O'Brien's apostrophe and double-barrelled hyphens.
- **Login and sign-up forms wrap their fields in `AutofillGroup`** with the right hints, `AutofillHints.newPassword` for sign up, `onDisposeAction: AutofillContextAction.cancel`, and `TextInput.finishAutofillContext()` only after a successful sign-in.
- **Visible label, not placeholder-only.** `InputDecoration(labelText: ...)`; helper text where the format is not obvious; errors under the field.
- **Hide the character counter** (`counterText: ''`) unless the limit is the point.

## Images

- **Never a bare `Image.network`.** Use a widget that shows a neutral placeholder while loading, fades the image in, and shows a small broken-image icon on failure — `cached_network_image` with `placeholder`/`errorWidget`, `image_fade`, or the project's own wrapper.
- **Reserve the space before the image arrives.** An image has no height until it loads, so everything below it jumps. Three ways: `AspectRatio` when you know the shape, explicit `width`/`height` when you know the size, or `Expanded` inside a parent with a fixed height. `fit` alone reserves nothing, and width alone reserves nothing.
- **Decode at display size.** A 48px avatar should not decode a 2000px photo: pass a `ResizeImage` with `width * devicePixelRatio`.
- **Every image carries `semanticLabel`**, or `excludeFromSemantics: true` when decorative.

## Values that can be missing

- **Never show the word "null" or an empty gap.** A value is missing when it is `null`, an empty string, or the literal text `"null"` that some backends send. Show a dash, or hide the widget:

```dart
extension UsableString on String? {
  bool get isUsable => this != null && this!.isNotEmpty && this! != 'null';
  String orPlaceholder([String placeholder = '-']) => isUsable ? this! : placeholder;
}
```

## Dates and numbers

- **Never print a raw `DateTime`** (`2016-06-24 14:44:00.000`). Format it, with the format chosen by where it appears: full month on a detail page, short month in a list, weekday when the user plans around it, time only when everything on screen is today, "Today"/"Yesterday" for recent items. Use `intl` with the user's language code.
- **Format numbers that answer "how much" or "how many"**: `1,234,567`, `$1,234.50`, `1.23M`. Do not format identifiers — order numbers, IDs, years, phone numbers.
- **Tabular figures on numbers that change or stack**: timers, counters, live prices, table columns. Not inside a sentence.

## Taps and feedback

- **Every `GestureDetector` with `onTap` gets `behavior: HitTestBehavior.opaque`**, or the gaps and padding in the child ignore taps. Use `translucent` only when something behind should also receive the tap.
- Prefer `InkWell` / `TextButton` over a bare `GestureDetector` so the user gets a ripple and the right semantics.
- Targets 48x48 logical pixels, 8px apart. Padding, not a bigger icon.
- Destructive actions are red from `colorScheme.error`, sit apart from the primary action, and confirm in a dialog that names the object.

## Content and copy

- Empty states say what this space is for and offer one action.
- Errors say what happened and what to do; never surface an exception string.
- Buttons are verb + object ("Save changes", "Add to cart"). No "Submit", no "OK".
- No emoji as icons; use the project's icon set, one family only.
- Loading a list under ~300ms shows nothing; past that, a skeleton shaped like the content.

## Before you call it done

- Scrolled the whole page on a small screen: content clears the system bar, horizontal lists reach the edge, no overflow stripes.
- Typed into every field with the keyboard: right keyboard, next/done keys move focus, keyboard closes on scroll.
- Loaded the screen on a slow connection: placeholders hold the layout, nothing jumps.
- Every value that can be null shows a dash, not "null".
- Dates and numbers formatted in the user's language.
- Every tappable area works at the edge of the padding, not just on the text.
