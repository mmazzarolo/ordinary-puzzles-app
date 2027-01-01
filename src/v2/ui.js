import React, { createContext, useContext, useState } from "react";
import { PixelRatio, Pressable, Text, View } from "react-native";

export const palette = {
  cobalt: [
    ["#fbfaf5", "#171e30", "#2848dc", "#9db2ff"],
    ["#11182b", "#f4f3fc", "#92b1ff", "#506595"],
  ],
  poppy: [
    ["#fff2e4", "#411c22", "#b4351a", "#ff9c73"],
    ["#34181d", "#fff1d9", "#ff9b72", "#a25043"],
  ],
  grove: [
    ["#e7f2e4", "#142f2b", "#006b52", "#80cbb2"],
    ["#112e29", "#edf6e3", "#86e6bb", "#387763"],
  ],
  ordinary: [
    ["#fdfbff", "#171520", "#464352", "#b3afbf"],
    ["#171520", "#fdfbff", "#d3cfe0", "#6a6879"],
  ],
};
export const Kit = createContext({});
export const useKit = () => useContext(Kit);
export const center = { alignItems: "center", justifyContent: "center" };
export const row = { flexDirection: "row", alignItems: "center" };
export const spread = { ...row, justifyContent: "space-between" };
export const abs = { position: "absolute" };
export function colors(name, night) {
  const [paper, ink, accent, soft] = palette[name][+night];
  return {
    paper,
    ink,
    accent,
    soft,
    night,
    onAccent: paper,
    muted: ink + "bd",
    edge: ink + "26",
    rule: ink + "71",
    tint: accent + "1f",
    warn: night ? "#ffb288" : "#a32f20",
  };
}
export function T({
  size = 20,
  color,
  children,
  weight = "Bold",
  style,
  fit = false,
  ...props
}) {
  const { c } = useKit();
  return (
    <Text
      {...(fit
        ? {
            numberOfLines: 1,
            adjustsFontSizeToFit: true,
            minimumFontScale: 0.53,
          }
        : {})}
      maxFontSizeMultiplier={size >= 26 ? 1.13 : 1.26}
      style={[
        {
          fontSize: size,
          fontFamily: "Averta-" + weight,
          includeFontPadding: false,
          color: color || c.ink,
          letterSpacing:
            weight === "Bold" ? -size * (size >= 30 ? 0.048 : 0.03) : -0.18,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
}
export function Title({ children, size = 44, ...props }) {
  const { c } = useKit();
  const mark = typeof children === "string" && children.match(/[.!?]$/)?.[0];
  return (
    <T size={size} fit accessibilityRole="header" {...props}>
      {mark ? children.slice(0, -1) : children}
      <Text style={{ color: c.accent }}>{mark || "."}</Text>
    </T>
  );
}
export function Action({
  children,
  id,
  label,
  onPress,
  style,
  disabled,
  quiet = false,
  ...props
}) {
  const { click } = useKit();
  return (
    <Pressable
      testID={id}
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          minHeight: 44,
          justifyContent: "center",
          opacity: disabled ? 0.37 : pressed ? 0.5 : 1,
        },
        style,
      ]}
      onPress={() => {
        if (!quiet) click();
        onPress?.();
      }}
      {...props}
    >
      {children}
    </Pressable>
  );
}
export function Icon({ name, size = 21, color }) {
  const { c } = useKit(),
    ink = color || c.ink;
  const line = (x, y, w, h, angle = 0, key = 0) => (
    <View
      key={key}
      style={{
        ...abs,
        left: x * size,
        top: y * size,
        width: w * size,
        height: h * size,
        borderRadius: 2,
        backgroundColor: ink,
        transform: [{ rotate: angle + "deg" }],
      }}
    />
  );
  // Use a 24-point grid for the book so both pages meet at the same spine.
  const bookLine = (key, x, y, w, h, angle = 0) =>
    line(x / 24, y / 24, w / 24, h / 24, angle, key);
  const arrow = name === "back" || name === "next";
  return (
    <View
      style={{
        width: size,
        height: size,
        ...center,
        transform: [{ rotate: name === "next" ? "180deg" : "0deg" }],
      }}
    >
      {name === "help" ? (
        <>
          {/* Android can rotate skewed pages apart. Only angle the page edges. */}
          {bookLine(1, 0, 2.5, 2, 17)}
          {bookLine(2, 11, 4.5, 2, 17)}
          {bookLine(3, 22, 2.5, 2, 17)}
          {bookLine(4, 0, 3.5, 13, 2, 10)}
          {bookLine(5, 11, 3.5, 13, 2, -10)}
          {bookLine(6, 0, 18.5, 13, 2, 10)}
          {bookLine(7, 11, 18.5, 13, 2, -10)}
        </>
      ) : name === "settings" ? (
        [0.26, 0.69].map((y, i) => (
          <View key={i} style={{ ...abs, top: y * size, width: size }}>
            {line(0, 0, 1, 0.095)}
            <View
              style={{
                ...abs,
                top: -0.118 * size,
                left: (i ? 0.54 : 0.14) * size,
                width: 0.33 * size,
                height: 0.33 * size,
                backgroundColor: c.paper,
                borderColor: ink,
                borderWidth: 1.8,
                borderRadius: size,
              }}
            />
          </View>
        ))
      ) : name === "progress" ? (
        [0.49, 0.95, 0.71].map((h, i) =>
          line(0.075 + i * 0.35, 1 - h, 0.15, h, 0, i),
        )
      ) : name === "close" ? (
        [
          line(0.03, 0.46, 0.94, 0.096, 45, 1),
          line(0.03, 0.46, 0.94, 0.096, -45, 2),
        ]
      ) : name === "undo" ? (
        <>
          {line(0.01, 0.22, 0.38, 0.095, -45, 1)}
          {line(0.01, 0.46, 0.38, 0.095, 45, 2)}
          <View
            style={{
              ...abs,
              left: size * 0.12,
              top: size * 0.34,
              width: size * 0.81,
              height: size * 0.6,
              borderColor: ink,
              borderWidth: size * 0.09,
              borderLeftWidth: 0,
              borderTopRightRadius: size * 0.3,
              borderBottomRightRadius: size * 0.3,
            }}
          />
        </>
      ) : arrow ? (
        <>
          {line(0.06, 0.45, 0.9, 0.09, 0, 1)}
          {line(0.007, 0.27, 0.54, 0.09, -45, 2)}
          {line(0.007, 0.63, 0.54, 0.09, 45, 3)}
        </>
      ) : (
        <>
          {line(0.28, 0.29, 0.49, 0.11, 45, 1)}
          {line(0.28, 0.6, 0.49, 0.11, -45, 2)}
        </>
      )}
    </View>
  );
}
export function Link({
  icon,
  after,
  children,
  accent = false,
  size = 20,
  style,
  ...rest
}) {
  const { c } = useKit(),
    color = accent ? c.accent : c.ink;
  return (
    <Action style={[{ ...row, gap: 9 }, style]} {...rest}>
      {icon && <Icon name={icon} color={color} size={size * 0.99} />}
      <T size={size} color={color} fit>
        {children}
      </T>
      {after && <Icon name={after} color={color} size={size} />}
    </Action>
  );
}
export function Back({ go, close = false }) {
  return (
    <Link
      icon={close ? "close" : "back"}
      size={18}
      id={close ? "close" : "back"}
      onPress={go}
      style={{ alignSelf: "flex-start" }}
    >
      {close ? "close" : "back"}
    </Link>
  );
}

export function Fit({ children, style }) {
  const [size, setSize] = useState(null);
  return (
    <View
      style={[{ flex: 1, ...center }, style]}
      onLayout={({
        nativeEvent: {
          layout: { width, height },
        },
      }) => {
        setSize((old) =>
          old?.width === width && old?.height === height
            ? old
            : { width, height },
        );
      }}
    >
      {size && size.width > 1 && size.height > 1
        ? children(size.width, size.height)
        : null}
    </View>
  );
}

export const paint = (c, j) =>
  j % 4 === 1 ? c.ink : j % 4 === 2 ? c.soft : c.accent;
// Flex centers the font line, but Averta's digits sit above its middle.
// Shift the glyph only, in whole screen pixels, at every board scale.
export function digitStyle(s) {
  const fontSize = s * 0.56;
  return {
    fontSize,
    fontFamily: "Averta-Bold",
    includeFontPadding: false,
    top: PixelRatio.roundToNearestPixel(fontSize * 0.06),
  };
}

export function Art({
  b,
  c,
  size: s,
  vertical = false,
  numbers = false,
  mini = false,
  mono = false,
}) {
  const pad = (mini ? 0.05 : 0.068) * s;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      style={{
        width: (vertical ? b.w : b.h) * s,
        height: (vertical ? b.h : b.w) * s,
      }}
    >
      {b.lines.map(({ i, n, cells }, j) => {
        const x = (p) => (vertical ? p % b.w : b.h - 1 - Math.floor(p / b.w)),
          y = (p) => (vertical ? Math.floor(p / b.w) : p % b.w);
        const a = cells[0],
          z = cells.at(-1),
          color = mono ? c.accent : paint(c, j);
        const fg = color === c.soft ? c.ink : c.paper;
        return (
          <React.Fragment key={j}>
            <View
              style={{
                ...abs,
                left: Math.min(x(a), x(z)) * s + pad,
                top: Math.min(y(a), y(z)) * s + pad,
                width: (1 + Math.abs(x(a) - x(z))) * s - 2 * pad,
                height: (1 + Math.abs(y(a) - y(z))) * s - 2 * pad,
                backgroundColor: color,
                borderRadius: (mini ? 0.15 : 0.102) * s,
              }}
            />
            {!mini &&
              cells.map((p) =>
                b.raw[p] === "." ? (
                  <View
                    key={p}
                    style={{
                      ...abs,
                      left: (x(p) + 0.388) * s,
                      top: (y(p) + 0.388) * s,
                      width: s * 0.224,
                      height: s * 0.224,
                      borderRadius: s * 0.12,
                      backgroundColor: fg,
                    }}
                  />
                ) : numbers && p === i ? (
                  <View
                    key={p}
                    style={{
                      ...abs,
                      ...center,
                      left: x(p) * s,
                      top: y(p) * s,
                      width: s,
                      height: s,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={[digitStyle(s), { color: fg }]}
                    >
                      {n}
                    </Text>
                  </View>
                ) : null,
              )}
          </React.Fragment>
        );
      })}
    </View>
  );
}
