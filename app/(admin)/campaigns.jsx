/**
 * Admin — Ad Campaigns (spend tracking + CRUD)
 *
 * getCampaigns(status) · createCampaign(CreateCampaignInput!) · updateCampaign · deleteCampaign
 * Tracks Meta/Google ad spend, leads, conversions, CPL, ROAS.
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2, Megaphone, Pencil, Plus, RefreshCw, Target, Trash2, TrendingUp, Users, Wallet, X,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Pill from '../../src/components/ui/Pill';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import DateField from '../../src/components/ui/DateField';
import { useToast } from '../../src/context/ToastContext';
import { ads } from '../../src/lib/marketingApi';
import { GET_CAMPAIGNS } from '../../src/graphql/queries';
import { CREATE_CAMPAIGN, UPDATE_CAMPAIGN, DELETE_CAMPAIGN } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR } from '../../src/utils/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'paused', label: 'Paused' },
  { key: 'completed', label: 'Completed' },
];

const PLATFORMS = [
  { key: 'Meta', color: '#1877F2' },
  { key: 'Google', color: '#EA4335' },
  { key: 'Instagram', color: '#C13584' },
  { key: 'Other', color: palette.slate[500] },
];

const STATUSES = ['active', 'paused', 'completed'];

function platformColor(p) { return (PLATFORMS.find(x => x.key === p) || PLATFORMS[3]).color; }

const emptyForm = {
  name: '', platform: 'Meta', spend: '', leads: '', conversions: '',
  roas: '', status: 'active', startDate: null, endDate: null,
};

function statusTone(s) {
  const v = (s || '').toLowerCase();
  if (v === 'active') return { bg: palette.primary[50], text: palette.primary[700], dot: palette.primary[500] };
  if (v === 'paused') return { bg: palette.amber[50], text: palette.amber[700], dot: palette.amber[500] };
  return { bg: palette.slate[100], text: palette.slate[600], dot: palette.slate[400] };
}

function Metric({ icon: Icon, label, value, color }) {
  return (
    <View style={styles.metric}>
      <Icon size={13} color={color || colors.textSubtle} />
      <Text style={styles.metricValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function CampaignCard({ c, onEdit, onDelete }) {
  const pc = platformColor(c.platform);
  const tone = statusTone(c.status);
  const cpl = c.cpl || (c.leads ? c.spend / c.leads : 0);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={[styles.platBadge, { backgroundColor: pc + '18' }]}>
          <Megaphone size={14} color={pc} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{c.name}</Text>
          <Text style={[styles.platName, { color: pc }]}>{c.platform || 'Campaign'}</Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
          <View style={[styles.dot, { backgroundColor: tone.dot }]} />
          <Text style={[styles.statusText, { color: tone.text }]}>{c.status || '—'}</Text>
        </View>
      </View>

      <View style={styles.metrics}>
        <Metric icon={Wallet} label="spend" value={formatINR(c.spend || 0)} color={palette.red[500]} />
        <View style={styles.mDiv} />
        <Metric icon={Users} label="leads" value={String(c.leads || 0)} />
        <View style={styles.mDiv} />
        <Metric icon={Target} label="CPL" value={cpl ? formatINR(Math.round(cpl)) : '—'} />
        <View style={styles.mDiv} />
        <Metric icon={TrendingUp} label="ROAS" value={c.roas ? `${c.roas}x` : '—'} color={palette.primary[600]} />
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.conv}>{c.conversions || 0} conversions</Text>
        <View style={{ flexDirection: 'row', gap: spacing[2] }}>
          <Pressable onPress={() => onEdit(c)} style={styles.iconBtn} hitSlop={6}><Pencil size={15} color={colors.textMuted} /></Pressable>
          <Pressable onPress={() => onDelete(c)} style={styles.iconBtn} hitSlop={6}><Trash2 size={15} color={palette.red[500]} /></Pressable>
        </View>
      </View>
    </View>
  );
}

export default function CampaignsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const onSyncAds = async () => {
    setSyncing(true);
    try {
      const r = await ads.sync();
      const metaCount = r?.result?.meta?.synced;
      if (r?.result?.meta?.ok) toast.success(`Synced ${metaCount} Meta campaign${metaCount !== 1 ? 's' : ''}`);
      else toast.info(r?.result?.meta?.reason || 'Connect Meta Ads in Integrations to sync');
      await refetch();
    } catch (e) { toast.error(e?.message || 'Sync failed'); }
    finally { setSyncing(false); }
  };

  const { data, loading, refetch } = useQuery(GET_CAMPAIGNS, {
    variables: { status: filter === 'all' ? null : filter },
    fetchPolicy: 'cache-and-network',
  });
  const [createCampaign] = useMutation(CREATE_CAMPAIGN, { refetchQueries: [{ query: GET_CAMPAIGNS, variables: { status: null } }] });
  const [updateCampaign] = useMutation(UPDATE_CAMPAIGN, { refetchQueries: [{ query: GET_CAMPAIGNS, variables: { status: null } }] });
  const [deleteCampaign] = useMutation(DELETE_CAMPAIGN, { refetchQueries: [{ query: GET_CAMPAIGNS, variables: { status: null } }] });

  const campaigns = data?.getCampaigns ?? [];
  const totals = useMemo(() => {
    const spend = campaigns.reduce((s, c) => s + (c.spend || 0), 0);
    const leads = campaigns.reduce((s, c) => s + (c.leads || 0), 0);
    return { spend, leads, cpl: leads ? spend / leads : 0 };
  }, [campaigns]);

  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openCreate = () => { setEditing(null); setForm(emptyForm); setSheet(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '', platform: c.platform || 'Meta',
      spend: c.spend != null ? String(c.spend) : '', leads: c.leads != null ? String(c.leads) : '',
      conversions: c.conversions != null ? String(c.conversions) : '', roas: c.roas != null ? String(c.roas) : '',
      status: c.status || 'active', startDate: c.startDate ? new Date(c.startDate) : null, endDate: c.endDate ? new Date(c.endDate) : null,
    });
    setSheet(true);
  };

  const onDelete = (c) => {
    Alert.alert('Delete campaign', `Delete "${c.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteCampaign({ variables: { id: c._id } }); toast.success('Campaign deleted'); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  const onSave = async () => {
    if (!form.name.trim()) return toast.error('Campaign name is required');
    const spend = form.spend ? parseFloat(form.spend) : 0;
    const leads = form.leads ? parseInt(form.leads, 10) : 0;
    const input = {
      name: form.name.trim(), platform: form.platform,
      spend, leads, conversions: form.conversions ? parseInt(form.conversions, 10) : 0,
      cpl: leads ? Math.round((spend / leads) * 100) / 100 : 0,
      roas: form.roas ? parseFloat(form.roas) : 0,
      status: form.status,
      startDate: form.startDate ? form.startDate.toISOString() : null,
      endDate: form.endDate ? form.endDate.toISOString() : null,
    };
    setSaving(true);
    try {
      if (editing) { await updateCampaign({ variables: { id: editing._id, input } }); toast.success('Campaign updated'); }
      else { await createCampaign({ variables: { input } }); toast.success('Campaign created'); }
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Ad Campaigns" subtitle="Spend, leads & ROAS tracking" back />

        {/* totals */}
        <View style={styles.totalsRow}>
          <View style={[styles.totalCard, { borderColor: palette.red[200] }]}>
            <Text style={[styles.totalValue, { color: palette.red[600] }]}>{formatINR(totals.spend)}</Text>
            <Text style={styles.totalLabel}>Total Spend</Text>
          </View>
          <View style={[styles.totalCard, { borderColor: palette.primary[200] }]}>
            <Text style={[styles.totalValue, { color: palette.primary[600] }]}>{totals.leads}</Text>
            <Text style={styles.totalLabel}>Total Leads</Text>
          </View>
          <View style={[styles.totalCard, { borderColor: palette.amber[200] }]}>
            <Text style={[styles.totalValue, { color: palette.amber[600] }]}>{totals.cpl ? formatINR(Math.round(totals.cpl)) : '—'}</Text>
            <Text style={styles.totalLabel}>Avg CPL</Text>
          </View>
        </View>

        {/* Sync ads */}
        <Pressable onPress={onSyncAds} disabled={syncing} style={[styles.syncBtn, syncing && { opacity: 0.7 }]}>
          {syncing ? <ActivityIndicator size="small" color={palette.primary[600]} /> : <RefreshCw size={14} color={palette.primary[600]} />}
          <Text style={styles.syncText}>{syncing ? 'Syncing…' : 'Sync Meta / Google spend'}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3], paddingBottom: spacing[2] }}>
          {FILTERS.map(f => <Pill key={f.key} active={filter === f.key} onPress={() => setFilter(f.key)}>{f.label}</Pill>)}
        </View>
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={150} />)}</View>
      ) : campaigns.length === 0 ? (
        <EmptyState icon={Megaphone} title="No campaigns" message="Track your Meta & Google ad spend, leads and ROAS here." />
      ) : (
        <FlatList
          data={campaigns}
          keyExtractor={c => c._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: 120, gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => <CampaignCard c={item} onEdit={openEdit} onDelete={onDelete} />}
        />
      )}

      <Pressable onPress={openCreate} style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}>
        <Plus size={24} color="#fff" />
      </Pressable>

      {/* form sheet */}
      <RNModal visible={sheet} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setSheet(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>{editing ? 'Edit Campaign' : 'New Campaign'}</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={bs.label}>Campaign Name *</Text>
              <TextInput style={bs.input} value={form.name} onChangeText={(t) => setF('name', t)} placeholder="e.g. Monsoon Treks – Meta" placeholderTextColor={colors.textDisabled} />

              <Text style={bs.label}>Platform</Text>
              <View style={bs.chipsWrap}>
                {PLATFORMS.map(p => {
                  const on = form.platform === p.key;
                  return (
                    <Pressable key={p.key} onPress={() => setF('platform', p.key)} style={[bs.chip, on && { backgroundColor: p.color + '18', borderColor: p.color }]}>
                      <Text style={[bs.chipText, on && { color: p.color, fontWeight: '800' }]}>{p.key}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}><Text style={bs.label}>Spend (₹)</Text>
                  <TextInput style={bs.input} value={form.spend} onChangeText={(t) => setF('spend', t.replace(/[^0-9.]/g, ''))} placeholder="5000" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
                <View style={{ flex: 1 }}><Text style={bs.label}>Leads</Text>
                  <TextInput style={bs.input} value={form.leads} onChangeText={(t) => setF('leads', t.replace(/[^0-9]/g, ''))} placeholder="40" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}><Text style={bs.label}>Conversions</Text>
                  <TextInput style={bs.input} value={form.conversions} onChangeText={(t) => setF('conversions', t.replace(/[^0-9]/g, ''))} placeholder="12" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
                <View style={{ flex: 1 }}><Text style={bs.label}>ROAS (x)</Text>
                  <TextInput style={bs.input} value={form.roas} onChangeText={(t) => setF('roas', t.replace(/[^0-9.]/g, ''))} placeholder="3.5" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
              </View>
              {form.spend && form.leads ? (
                <Text style={bs.calcHint}>CPL auto-calculated: {formatINR(Math.round(parseFloat(form.spend) / parseInt(form.leads, 10)))} per lead</Text>
              ) : null}

              <Text style={bs.label}>Status</Text>
              <View style={bs.chipsWrap}>
                {STATUSES.map(st => {
                  const on = form.status === st;
                  return (
                    <Pressable key={st} onPress={() => setF('status', st)} style={[bs.chip, on && bs.chipOn]}>
                      <Text style={[bs.chipText, on && bs.chipTextOn]}>{st}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}><Text style={bs.label}>Start Date</Text>
                  <DateField value={form.startDate} onChange={(d) => setF('startDate', d)} placeholder="Any" /></View>
                <View style={{ flex: 1 }}><Text style={bs.label}>End Date</Text>
                  <DateField value={form.endDate} minimumDate={form.startDate} onChange={(d) => setF('endDate', d)} placeholder="Any" /></View>
              </View>
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>{editing ? 'Save Changes' : 'Create Campaign'}</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  totalsRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  totalCard: { flex: 1, backgroundColor: colors.bgElevated, borderWidth: 1, borderRadius: radius.lg, padding: spacing[3], alignItems: 'center', gap: 2 },
  totalValue: { fontSize: typography.size.base, fontWeight: '800' },
  totalLabel: { fontSize: typography.size['2xs'], color: colors.textMuted, fontWeight: typography.weight.medium },
  syncBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[3], paddingVertical: spacing[2], borderRadius: radius.lg, backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200] },
  syncText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.primary[700] },

  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[3], ...shadow.xs },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  platBadge: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  platName: { fontSize: typography.size['2xs'], fontWeight: '700', marginTop: 1 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },

  metrics: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderMuted },
  metric: { flex: 1, alignItems: 'center', gap: 2 },
  metricValue: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.text },
  metricLabel: { fontSize: 9, color: colors.textSubtle, fontWeight: typography.weight.medium },
  mDiv: { width: StyleSheet.hairlineWidth, height: 26, backgroundColor: colors.borderMuted },

  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  conv: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: typography.weight.medium },
  iconBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },

  fab: { position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '90%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  chipOn: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  chipText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600', textTransform: 'capitalize' },
  chipTextOn: { color: palette.primary[700], fontWeight: '800' },
  calcHint: { fontSize: typography.size['2xs'], color: palette.primary[600], marginTop: spacing[2], fontWeight: typography.weight.medium },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
