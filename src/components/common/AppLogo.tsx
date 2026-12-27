import { Image } from "expo-image";
import { View, type StyleProp, type ViewStyle } from "react-native";

const logoMain = require("@/assets/images/logo/hibbullah-main.png");

type AppLogoProps = {
  size?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Shared brand mark. The source artwork includes a presentation margin, so
 * overscan the image inside a clipped square to keep the blue tile edge-to-edge.
 */
export default function AppLogo({ size = 40, style }: AppLogoProps) {
  const bleed = size * 0.13;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.22,
          overflow: "hidden",
        },
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Hibbullah"
    >
      <Image
        source={logoMain}
        style={{
          position: "absolute",
          width: size + bleed * 2,
          height: size + bleed * 2,
          left: -bleed,
          top: -bleed,
        }}
        contentFit="cover"
        priority="high"
      />
    </View>
  );
}
