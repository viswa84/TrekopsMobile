/**
 * Admin — Integrations (connect WhatsApp / storage / etc. per company)
 * listSupportedIntegrations · listIntegrations · upsertIntegration · testIntegration · deleteIntegration
 * Dynamic forms built from each provider's requiredFields (→credentials) + metaFields (→meta).
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal as RNModal, Platform,
  Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Plug, Plug2, ShieldCheck, TestTube, Trash2, X } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { LIST_SUPPORTED_INTEGRATIONS, LIST_INTEGRATIONS } from '../../src/graphql/queries';
import { UPSERT_INTEGRATION, DELETE_INTEGRATION, TEST_INTEGRATION } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';

export default function IntegrationsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [active, setActive] = useState(null); // supported provider being configured
  const [creds, setCreds] = useState({});
  const [meta, setMeta] = useState({});
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const supported = useQuery(LIST_SUPPORTED_INTEGRATIONS, { fetchPolicy: 'cache-and-network' });
  const installed = useQuery(LIST_INTEGRATIONS, { fetchPolicy: 'cache-and-network' });
  const [upsert] = useMutation(UPSERT_INTEGRATION, { refetchQueries: [{ query: LIST_INTEGRATIONS }] });
  const [del] = useMutation(DELETE_INTEGRATION, { refetchQueries: [{ query: LIST_INTEGRATIONS }] });
  const [test] = useMutation(TEST_INTEGRATION);

  const providers = supported.data?.listSupportedIntegrations ?? [];
  const byProvider = useMemo(() => {
    const m = {};
    (installed.data?.listIntegrations ?? []).forEach(i => { m[i.provider] = i; });
    return m;
  }, [installed.data]);

  const openConfig = (p) => {
    const existing = byProvider[p.name];
    setActive(p);
    setCreds({});
    setMeta(existing?.meta || {});
    setEnabled(existing ? existing.enabled !== false : true);
  };

  const onSave = async () => {
    // require all required credential fields (only if not already connected, or if user typed something)
    const existing = byProvider[active.name];
    const reqMissing = (active.requiredFields || []).filter(f => f.required && !creds[f.key] && !existing?.hasCredentials);
    if (reqMissing.length) return toast.error(`Enter: ${reqMissing.map(f => f.label).join(', ')}`);
    setSaving(true);
    try {
      const credPayload = Object.keys(creds).length ? creds : undefined; // omit → keep existing
      await upsert({ variables: { provider: active.name, credentials: credPayload, meta, enabled } });
      toast.success(`${active.displayName} saved`);
      setActive(null);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  const onTest = async (providerName) => {
    try {
      const { data } = await test({ variables: { provider: providerName } });
      const r = data?.testIntegration;
      r?.success ? toast.success(r.message || 'Connection OK') : toast.error(r?.message || 'Test failed');
    } catch (e) { toast.error(e?.message || 'Test failed'); }
  };

  const onDisconnect = (p) => {
    Alert.alert('Disconnect', `Disconnect ${p.displayName}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: async () => {
        try { await del({ variables: { provider: p.name } }); toast.success('Disconnected'); }
        catch (e) { toast.error(e?.message || 'Could not disconnect'); }
      } },
    ]);
  };

  const loading = supported.loading && !supported.data;

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Integrations" subtitle="Connect WhatsApp, storage & more" back />
      </View>

      {loading ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={92} />)}</View>
      ) : providers.length === 0 ? (
        <EmptyState icon={Plug} title="No integrations" message="No supported integrations are available." />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[3] }}>
          {providers.map(p => {
            const inst = byProvider[p.name];
            const connected = !!inst && inst.enabled !== false;
            return (
              <View key={p.name} style={styles.card}>
                <View style={styles.top}>
                  <View style={[styles.icon, { backgroundColor: connected ? palette.primary[50] : colors.bgMuted }]}>
                    <Plug2 size={18} color={connected ? palette.primary[600] : colors.textSubtle} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{p.displayName}</Text>
                    {p.description ? <Text style={styles.desc} numberOfLines={2}>{p.description}</Text> : null}
                  </View>
                  {inst ? (
                    <View style={[styles.badge, { backgroundColor: connected ? palette.primary[50] : palette.amber[50] }]}>
                      <Text style={[styles.badgeText, { color: connected ? palette.primary[700] : palette.amber[700] }]}>{connected ? 'Connected' : 'Disabled'}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.actions}>
                  <Pressable onPress={() => openConfig(p)} style={[styles.btn, styles.btnPrimary]}><ShieldCheck size={14} color="#fff" /><Text style={styles.btnPrimaryText}>{inst ? 'Configure' : 'Connect'}</Text></Pressable>
                  {inst ? <Pressable onPress={() => onTest(p.name)} style={styles.btn}><TestTube size={14} color={palette.primary[600]} /><Text style={styles.btnText}>Test</Text></Pressable> : null}
                  {inst ? <Pressable onPress={() => onDisconnect(p)} style={styles.btnDanger}><Trash2 size={14} color={palette.red[500]} /></Pressable> : null}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Config sheet */}
      <RNModal visible={!!active} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setActive(null)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setActive(null)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>{active?.displayName}</Text>
              <Pressable onPress={() => setActive(null)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {byProvider[active?.name]?.hasCredentials ? (
                <Text style={bs.hint}>Credentials are saved. Leave blank to keep them, or re-enter to replace.</Text>
              ) : null}
              {(active?.requiredFields || []).map(f => (
                <View key={f.key}>
                  <Text style={bs.label}>{f.label}{f.required ? ' *' : ''}</Text>
                  <TextInput
                    style={bs.input}
                    value={creds[f.key] || ''}
                    onChangeText={(t) => setCreds(c => ({ ...c, [f.key]: t }))}
                    placeholder={f.placeholder || ''}
                    placeholderTextColor={colors.textDisabled}
                    secureTextEntry={!!f.secret}
                    autoCapitalize="none"
                  />
                </View>
              ))}
              {(active?.metaFields || []).map(f => (
                <View key={f.key}>
                  <Text style={bs.label}>{f.label}{f.required ? ' *' : ''}</Text>
                  <TextInput
                    style={bs.input}
                    value={meta[f.key] || ''}
                    onChangeText={(t) => setMeta(m => ({ ...m, [f.key]: t }))}
                    placeholder={f.placeholder || ''}
                    placeholderTextColor={colors.textDisabled}
                    autoCapitalize="none"
                  />
                </View>
              ))}
              <View style={bs.switchRow}>
                <Text style={bs.switchLabel}>Enabled</Text>
                <Switch value={enabled} onValueChange={setEnabled} trackColor={{ true: palette.primary[500] }} />
              </View>
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>Save Integration</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[3], ...shadow.xs },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  icon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  desc: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  badgeText: { fontSize: 9, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: spacing[2] },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.lg, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  btnText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.primary[700] },
  btnPrimary: { backgroundColor: palette.primary[600], borderColor: palette.primary[600] },
  btnPrimaryText: { fontSize: typography.size.xs, fontWeight: '700', color: '#fff' },
  btnDanger: { width: 34, height: 34, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.red[50], borderWidth: 1, borderColor: palette.red[200] },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '90%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  hint: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: spacing[2], backgroundColor: colors.bgMuted, padding: spacing[2], borderRadius: radius.md },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[4], padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  switchLabel: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
