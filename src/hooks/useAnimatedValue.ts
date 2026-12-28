import { useState } from "react";
import { Animated } from "react-native";

// React Native ships its own useAnimatedValue, but react-native-web doesn't
// export it, so importing that one crashes the web build.
export function useAnimatedValue(initialValue: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initialValue));
  return value;
}
