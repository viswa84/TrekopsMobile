/**
 * AnimatedTabBar — clean animated bottom tab bar
 *
 *  • Selected tab: icon scales up + lifts with a spring bounce, colour → brand
 *  • Inactive tabs: slate icon + dimmed label
 *  • No background pill — just colour + scale (per design request)
 *  • Filters out hidden (href:null) routes · light haptics · safe-area aware
 */
import { useEffect, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useCompanyTheme } from '../../context/CompanyThemeContext';

const BAR_H = 58;
const INACTIVE = '#94A3B8'; // slate-400
const ICON_CFG = { damping: 11, stiffness: 230, mass: 0.6 };

function TabItem({ label, iconFn, isFocused, activeColor, onPress, onLongPress }) {
  const scale = useSharedValue(isFocused ? 1.18 : 1);
  const ty    = useSharedValue(isFocused ? -3 : 0);

  useEffect(() => {
    scale.value = withSpring(isFocused ? 1.18 : 1, ICON_CFG);
    ty.value    = withSpring(isFocused ? -3 : 0, ICON_CFG);
  }, [isFocused]);

  const iconAnim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: ty.value }],
  }));

  const col = isFocused ? activeColor : INACTIVE;

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={styles.tab}>
      <Animated.View style={iconAnim}>
        {iconFn({ color: col, size: 23, focused: isFocused })}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[styles.label, { color: col, fontWeight: isFocused ? '800' : '500', opacity: isFocused ? 1 : 0.7 }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function AnimatedTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { primary } = useCompanyTheme();
  const activeColor = primary[600];

  const visibleRoutes = useMemo(
    () => state.routes.filter(r => {
      const o = descriptors[r.key]?.options;
      if (!o) return false;
      if (o.tabBarItemStyle?.display === 'none') return false;
      if (!o.tabBarIcon) return false;
      return true;
    }),
    [state.routes], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const activeRoute = state.routes[state.index];

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={[styles.row, { height: BAR_H }]}>
        {visibleRoutes.map(route => {
          const { options } = descriptors[route.key];
          const isFocused = route.key === activeRoute?.key;
          const label = typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel : (options.title ?? route.name);

          return (
            <TabItem
              key={route.key}
              label={label}
              iconFn={options.tabBarIcon}
              isFocused={isFocused}
              activeColor={activeColor}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.06, shadowRadius: 12 },
      android: { elevation: 16 },
    }),
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 8 },
  label: { fontSize: 10, letterSpacing: 0.2 },
});
