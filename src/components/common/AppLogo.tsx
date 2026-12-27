import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

const logoMain = require("@/assets/images/logo/hibbullah-main-fullbleed.png");

type AppLogoProps = {
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/** Shared full-bleed brand mark used across customer, admin, and auth surfaces. */
export default function AppLogo({ size = 40, style }: AppLogoProps) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.22, overflow: "hidden" }, style]}>
      <Image
        source={logoMain}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        priority="high"
        accessibilityLabel="Hibbullah"
      />
    </View>
  );
}
