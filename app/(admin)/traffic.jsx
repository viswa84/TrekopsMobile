/**
 * Admin — Traffic / Analytics overview
 * getTrafficOverview(days) → totalVisits, trekPageVisits, depPageVisits, trend[], treks[]
 */
import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarRange, Eye, Mountain, TrendingUp } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Pill from '../../src/components/ui/Pill';
import Card from '../../src/components/ui/Card';
import EmptyState from '../../src/components/ui/EmptyState';
import { Skeleton } from '../../src/components/ui/Skeleton';
import { GET_TRAFFIC_OVERVIEW } from '../../src/graphql/queries';
import { colors, palette, radius, spacing, typography } from '../../src/theme';
import { formatCompactNumber } from '../../src/utils/format';

const RANGES = [{ key: 7, label: '7 days' }, { key: 30, label: '30 days' }, { key: 90, label: '90 days' }];

function Kpi({ icon: Icon, label, value, color }) {
  return (
    <View style={styles.kpi}>
      <View style={[styles.kpiIcon, { backgroundColor: color + '18' }]}><Icon size={16} color={color} /></View>
      <Text style={styles.kpiValue}>{formatCompactNumber(value || 0)}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

export default function TrafficScreen() {
  const [days, setDays] = useState(30);
  const { data, loading } = useQuery(GET_TRAFFIC_OVERVIEW, { variables: { days }, fetchPolicy: 'cache-and-network' });
  const t = data?.getTrafficOverview;
  const trend = t?.trend ?? [];
  const maxV = Math.max(1, ...trend.map(x => x.visits || 0));
  const treks = [...(t?.treks ?? [])].sort((a, b) => (b.totalVisits || 0) - (a.totalVisits || 0)).slice(0, 8);

  return (
    <Screen scroll>
      <PageHeader title="Traffic" subtitle="Booking-page visits & top treks" back />

      <View style={{ flexDirection: 'row', gap: spacing[2], marginBottom: spacing[4] }}>
        {RANGES.map(r => <Pill key={r.key} active={days === r.key} onPress={() => setDays(r.key)}>{r.label}</Pill>)}
      </View>

      {loading && !data ? (
        <Card><Skeleton height={120} /></Card>
      ) : !t ? (
        <EmptyState icon={Eye} title="No traffic data" message="Visits to your booking pages will appear here." />
      ) : (
        <>
          <View style={styles.kpiRow}>
            <Kpi icon={Eye} label="Total Visits" value={t.totalVisits} color={palette.primary[600]} />
            <Kpi icon={Mountain} label="Trek Pages" value={t.trekPageVisits} color={palette.blue[600]} />
            <Kpi icon={CalendarRange} label="Departure Pages" value={t.depPageVisits} color={palette.purple[600]} />
          </View>

          {/* trend mini bar chart */}
          {trend.length ? (
            <Card style={{ marginTop: spacing[4] }}>
              <View style={styles.cardHead}><TrendingUp size={16} color={palette.primary[600]} /><Text style={styles.cardTitle}>Visits trend</Text></View>
              <View style={styles.chart}>
                {trend.slice(-30).map((d, i) => (
                  <View key={i} style={styles.barCol}>
                    <View style={[styles.bar, { height: `${Math.max(4, ((d.visits || 0) / maxV) * 100)}%` }]} />
                  </View>
                ))}
              </View>
              <View style={styles.chartAxis}>
                <Text style={styles.axisText}>{trend[0]?.date?.slice(5) || ''}</Text>
                <Text style={styles.axisText}>{trend[trend.length - 1]?.date?.slice(5) || ''}</Text>
              </View>
            </Card>
          ) : null}

          {/* top treks */}
          <Card style={{ marginTop: spacing[4] }}>
            <View style={styles.cardHead}><Mountain size={16} color={palette.primary[600]} /><Text style={styles.cardTitle}>Most-viewed treks</Text></View>
            {treks.length === 0 ? (
              <Text style={styles.none}>No trek visits yet.</Text>
            ) : treks.map((tk, i) => {
              const pct = Math.round(((tk.totalVisits || 0) / Math.max(1, treks[0].totalVisits || 1)) * 100);
              return (
                <View key={tk.trekId || i} style={styles.trekRow}>
                  <Text style={styles.rank}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.trekName} numberOfLines={1}>{tk.trekName || 'Trek'}</Text>
                    <View style={styles.trekBarBg}><View style={[styles.trekBarFill, { width: `${pct}%` }]} /></View>
                  </View>
                  <Text style={styles.trekVisits}>{formatCompactNumber(tk.totalVisits || 0)}</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kpiRow: { flexDirection: 'row', gap: spacing[2] },
  kpi: { flex: 1, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderMuted, borderRadius: radius.lg, padding: spacing[3], gap: 4 },
  kpiIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kpiValue: { fontSize: typography.size.lg, fontWeight: '800', color: colors.text, marginTop: 2 },
  kpiLabel: { fontSize: 9, color: colors.textMuted, fontWeight: typography.weight.medium },

  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[3] },
  cardTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 2 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', backgroundColor: palette.primary[400], borderRadius: 2, minHeight: 3 },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing[2] },
  axisText: { fontSize: typography.size['2xs'], color: colors.textSubtle },

  none: { fontSize: typography.size.sm, color: colors.textMuted, paddingVertical: spacing[2] },
  trekRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[2] },
  rank: { fontSize: typography.size.sm, fontWeight: '800', color: colors.textSubtle, width: 18 },
  trekName: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  trekBarBg: { height: 6, borderRadius: 3, backgroundColor: colors.bgMuted, marginTop: 4, overflow: 'hidden' },
  trekBarFill: { height: '100%', borderRadius: 3, backgroundColor: palette.primary[500] },
  trekVisits: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text },
});
