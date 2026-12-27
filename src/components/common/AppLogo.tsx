import { Image } from "expo-image";
import type { ImageStyle, StyleProp } from "react-native";

const logoMain = require("@/assets/images/logo/hibbullah-main.png");

type AppLogoProps = {
  size?: number;
  style?: StyleProp<ImageStyle>;
  variant?: "dark" | "white";
};

export default function AppLogo({ size = 40, style }: AppLogoProps) {
  return (
    <Image
      source={logoMain}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.22,
        },
        style,
      ]}
      contentFit="cover"
      priority="high"
      accessibilityLabel="Hibbullah app icon"
    />
  );
}