import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { TravelPersona } from '../types';
import { colors } from '../theme/tokens';

interface TravelPersonaArtProps {
  persona: TravelPersona;
  size?: number;
  rounded?: boolean;
}

export const TravelPersonaArt: React.FC<TravelPersonaArtProps> = ({
  persona,
  size = 44,
  rounded = true,
}) => {
  const borderRadius = rounded ? size / 2 : 14;
  const gradId = `tp_bg_${persona.id.replace(/[^a-zA-Z0-9_]/g, '')}`;

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius,
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={gradId} cx="50%" cy="40%" r="60%">
            <Stop offset="0%" stopColor={persona.accentColor} stopOpacity="0.45" />
            <Stop offset="70%" stopColor="#16181F" stopOpacity="0.96" />
            <Stop offset="100%" stopColor="#0A0B0F" stopOpacity="1" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
      </Svg>
      <Text style={{ fontSize: Math.round(size * 0.46) }}>{persona.emoji}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
});
