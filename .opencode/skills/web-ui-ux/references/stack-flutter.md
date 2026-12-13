# Flutter stack notes

Read this when the project is a Flutter app (mobile, desktop, or Flutter web). The method in SKILL.md is unchanged: brief, mode, tokens, hierarchy, states, contrast, review. This file says where each decision lands in Flutter code.

## 1. What changes

There is no CSS. The token layer is `ThemeData` and a few Dart constants, layout is a widget tree with constraints, and states come from `WidgetState` rather than pseudo-classes. Two consequences:

- **Constraints go down, sizes go up, the parent sets position.** Almost every "my layout is broken" bug is a widget asking for more space than its parent gave. Read the constraint before you change the child.
- **Style values are Dart.** Type, spacing and radius have no theme slot for every case, so define them once as constants and import them. A `fontSize: 13` typed inline is the Flutter version of a raw hex.

## 2. The token layer

**a. One `ThemeData`, built from a seed.** Never per-screen themes.

```dart
MaterialApp(
  theme: AppTheme.light,
  darkTheme: AppTheme.dark,
  themeMode: ThemeMode.system,
)

abstract final class AppTheme {
  static final ThemeData light = _build(Brightness.light);
  static final ThemeData dark = _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final ColorScheme scheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF2F5D50),   // the one accent
      brightness: brightness,
    );
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: scheme.surface,
      fontFamily: 'Inter',
      visualDensity: VisualDensity.standard,
    );
  }
}
```

**b. Colour by role, never by value.** Use the `ColorScheme` roles, which are already semantic:

| Role | Job |
|---|---|
| `surface` / `surfaceContainerHighest` | page, raised card, sunken well |
| `onSurface` / `onSurfaceVariant` | primary and secondary text |
| `outline` / `outlineVariant` | borders, dividers |
| `primary` / `onPrimary` | solid action fill and its text |
| `error` / `onError` / `errorContainer` | destructive and error surfaces |

`Theme.of(context).colorScheme.primary` — not `Colors.teal`. A `Colors.grey` anywhere in a component is a token that is missing. `ColorScheme.fromSeed` gives you a harmonious ramp for free; use its roles instead of inventing hexes on top.

**c. Type, spacing and radius as constants.**

```dart
abstract final class Insets {
  static const double xs = 4, sm = 8, md = 12, lg = 16, xl = 24, xxl = 32, section = 48;
}

abstract final class Radii {
  static const BorderRadius sm = BorderRadius.all(Radius.circular(6));
  static const BorderRadius md = BorderRadius.all(Radius.circular(10));
  static const BorderRadius lg = BorderRadius.all(Radius.circular(16));
}
```

For type, prefer the `TextTheme` slots (`displaySmall`, `titleMedium`, `bodyMedium`, `labelSmall`) and adjust the scale once in `ThemeData.textTheme`. If you need a size the scale does not have, add a constant — do not scatter `TextStyle(fontSize: 17)`.

## 3. Typography

- Use `Theme.of(context).textTheme.<slot>` rather than `TextStyle(fontSize: ...)`. A widget that hardcodes a size does not follow the theme and breaks when the user scales text.
- Respect system text scaling: Flutter does it by default with `MediaQuery.textScalerOf`. Never clamp it to 1.0. If a layout breaks at 200%, fix the layout (wrap, scroll, `Flexible`) — do not disable scaling.
- Numbers in tables, timers and metrics get tabular figures: `fontFeatures: [FontFeature.tabularFigures()]`.

## 4. Layout and responsive

- Decide on **available window width**, not device type. Apps run in split screen, on foldables and in resizable desktop windows, so "phone vs tablet" checks are wrong.
- Use `LayoutBuilder` and `constraints.maxWidth` for the widget that changes. Use `MediaQuery.sizeOf(context)` only for whole-window facts.
- Never use `MediaQuery.orientationOf` or `OrientationBuilder` to switch layouts, and never lock the orientation.
- Material 3 window classes as breakpoints: compact under 600, medium 600-840, expanded 840-1200, large above 1200. Name them once.

```dart
const double kMedium = 600, kExpanded = 840;

LayoutBuilder(
  builder: (context, constraints) {
    if (constraints.maxWidth >= kExpanded) return _TwoPane();
    if (constraints.maxWidth >= kMedium) return _Rail();
    return _SingleColumn();
  },
)
```

- Navigation follows the width: `NavigationBar` (5 destinations max) on compact, `NavigationRail` on medium, `NavigationDrawer` on expanded. Do not show a bottom bar and a rail for the same items.
- On large screens, stop content from stretching: `ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720))` inside a `Center`, or a `GridView.builder` with `SliverGridDelegateWithMaxCrossAxisExtent`.
- Distribute space with `Expanded` (fills) and `Flexible` (up to a limit). Both inside a `Row` or `Column` that has bounded space.
- Lists of unknown length use `ListView.builder` / `GridView.builder`, never a `Column` of children in a scroll view.

## 5. States

Flutter widgets carry default, hover, focus and pressed through `WidgetState` (formerly `MaterialState`). You still owe the rest:

```dart
ElevatedButton(
  style: ButtonStyle(
    backgroundColor: WidgetStateProperty.resolveWith((states) {
      if (states.contains(WidgetState.disabled)) return scheme.onSurface.withValues(alpha: 0.12);
      if (states.contains(WidgetState.pressed)) return scheme.primary.withValues(alpha: 0.85);
      return scheme.primary;
    }),
  ),
  onPressed: loading ? null : _submit,
  child: loading
      ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
      : const Text('Save changes'),
)
```

- **Loading**: keep the control's size, swap in a small indicator, and block repeat taps. For lists, a skeleton that matches the real row height, not a centred spinner over a blank page.
- **Empty**: an icon, one line of explanation, one action. Never a bare "No data".
- **Error**: message plus a retry action, inline where the data would be.
- **Selected**: fill from `secondaryContainer` plus a check icon or weight change, never colour alone.
- Every async surface needs all four branches: loading, error, empty, data.

## 6. Accessibility

- `Semantics(label: ..., button: true)` on custom tappable widgets; `ExcludeSemantics` on decorative icons; `MergeSemantics` when a row of text and icon is one control.
- Tap targets at least 48x48 logical pixels (Material), 8px apart. A small icon needs padding, not a bigger icon.
- Check contrast against `ColorScheme` roles: 4.5:1 for body, 3:1 for large text and control boundaries. `ColorScheme.fromSeed` does not guarantee it for your custom pairs — measure.
- Support text scaling and bold text; test at 200%.
- Announce dynamic changes (errors, toasts, async results) with `SemanticsService.announce` or a live-region equivalent, not only a visual change.
- Every image carries `semanticLabel`; decorative images get `excludeFromSemantics: true`.

## 7. Motion

- Implicit first: `AnimatedContainer`, `AnimatedOpacity`, `AnimatedSwitcher`, `AnimatedScale`. Reach for `AnimationController` only for gestures, staggered or interruptible motion.
- Durations: 150-250ms for state changes, 250-350ms for screen transitions, `Curves.easeOutCubic` as the default. One duration for everything is a tell.
- Pass the `child` into `AnimatedBuilder` so the subtree is not rebuilt every frame.
- Honour reduced motion: `MediaQuery.disableAnimationsOf(context)` — skip the movement, keep the state change.
- Hero transitions for shared elements between screens, and only when the element genuinely continues.

## 8. Forui, if the project uses it

Forui is a shadcn-style widget library and an alternative to Material. Its theme is a real object graph, so the token layer lives there:

- `FTheme(data: ...)` at the app root; brightness is **not** automatic, set light and dark explicitly.
- `FThemeData` holds `colors` (`FColors`), `typography` (`FTypography` / `FTypeface`), `icons` (`FIcons.lucide()`), `style` (`FStyle`), `haptics` (`FHapticFeedback`) and `breakpoints`.
- Breakpoints follow Tailwind: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `xl2` 1536, available as `theme.breakpoints.md`.
- Every theme ships desktop and touch variants with different padding and font sizes; `context.platformVariant` picks one, and `FTheme(platform: ...)` overrides it.
- Generate a theme with the CLI or Forui Create and edit that file. Hand-editing the built-in `FTheme.neutral` is discouraged and drifts.

Do not mix Forui widgets and Material widgets for the same job. Pick one library per app and keep the theme in one place.

## 9. Verify

- Run the app, not just `flutter analyze`. Resize the window through all three width classes and look at each.
- Check the states by hand: tap, long-press, keyboard focus (desktop), disabled, loading, error.
- Widget tests for the branches, and a golden test per screen if the project already uses goldens. A golden that was never looked at is not a verification.
- Run with a screen reader once (TalkBack or VoiceOver), and with large text enabled.

## 10. Checklist

- One `ThemeData` from one seed colour; roles used everywhere, no `Colors.*` in components.
- Type from `TextTheme` slots; text scaling untouched.
- Spacing and radii from constants.
- Layout decided on `constraints.maxWidth`; navigation changes with the width class; content capped on large screens.
- Loading, empty, error, selected built for every async surface.
- Targets 48x48, semantics on custom controls, contrast measured.
- Reduced motion honoured.
- Looked at on a real render at three widths.
