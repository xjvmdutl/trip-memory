import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export function PhotoShade() {
  const id = 'shade' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#041020" stopOpacity={0.25} />
            <Stop offset="30%" stopColor="#041020" stopOpacity={0.04} />
            <Stop offset="72%" stopColor="#030914" stopOpacity={0.72} />
            <Stop offset="100%" stopColor="#030914" stopOpacity={0.98} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
