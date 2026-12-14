/**
 * Admin — Broadcast (bulk WhatsApp template send)
 *
 * Flow:
 *   1. Pick a customer filter (all / city / trek / departure / booking-status)
 *   2. Tap Preview → see recipient count + estimated cost
 *   3. Pick an approved template, fill text params
 *   4. Tap Send → POST /api/marketing/bulk-send
 *
 * Below the form: campaign history list (cancel pending).
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle, CheckCircle2, FileText, Megaphone, Send, Users, Wallet, X,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Card from '../../src/components/ui/Card';
import EmptyState from '../../src/components/ui/EmptyState';
import { useToast } from '../../src/context/ToastContext';
import { GET_CITIES, GET_TREKS, GET_DEPARTURES } from '../../src/graphql/queries';
import { marketing } from '../../src/lib/marketingApi';
import { getTemplates } from '../../src/lib/chatApi';
import { parseTemplateSpec, totalParamCount, buildTemplateComponents } from '../../src/lib/waTemplate';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR } from '../../src/utils/format';

const FILTER_TYPES = [
  { key: 'all',     label: 'All Customers' },
  { key: 'city',    label: 'By City' },
  { key: 'trek',    label: 'By Trek' },
  { key: 'booking', label: 'By Booking Status' },
];
const BOOKING_STATUSES = ['paid', 'pending', 'cancelled'];

export default function BroadcastScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const [filterType, setFilterType] = useState('all');
  const [cityId, setCityId] = useState('');
  const [trekId, setTrekId] = useState('');
  const [bookingStatus, setBookingStatus] = useState('paid');
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [tplOpen, setTplOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [tplLoading, setTplLoading] = useState(false);
  const [picked, setPicked] = useState(null);
  const [params, setParams] = useState({ header: [], body: [] });
  const [sending, setSending] = useState(false);

  const [campaigns, setCampaigns] = useState([]);
  const [campaignsLoading, setCampaignsLoading] = useState(false);

  const { data: citiesData } = useQuery(GET_CITIES, { variables: { isActive: true }, fetchPolicy: 'cache-first' });
  const { data: treksData }  = useQuery(GET_TREKS,  { variables: { isActive: true }, fetchPolicy: 'cache-first' });
  const cities = citiesData?.getCities ?? [];
  const treks = treksData?.getTreks ?? [];

  const filters = useMemo(() => {
    if (filterType === 'city') return cityId ? { cityId } : {};
    if (filterType === 'trek') return trekId ? { trekId } : {};
    if (filterType === 'booking') return { bookingStatus };
    return {};
  }, [filterType, cityId, trekId, bookingStatus]);

  const loadCampaigns = async () => {
    setCampaignsLoading(true);
    try { const r = await marketing.listCampaigns(1, 10); setCampaigns(r?.campaigns || []); }
    catch (e) { /* silent */ }
    finally { setCampaignsLoading(false); }
  };
  useEffect(() => { loadCampaigns(); }, []);

  const doPreview = async () => {
    setLoadingPreview(true);
    try {
      const r = await marketing.preview(filters);
      setPreview(r);
    } catch (e) { toast.error(e?.message || 'Preview failed'); }
    finally { setLoadingPreview(false); }
  };

  const openTemplates = async () => {
    if (!preview || (preview.totalCount || 0) === 0) return toast.error('Run preview first and ensure recipients > 0');
    setTplOpen(true);
    if (templates.length === 0) {
      setTplLoading(true);
      try { setTemplates(await getTemplates()); }
      catch (e) { toast.error(e?.message || 'Could not load templates'); }
      finally { setTplLoading(false); }
    }
  };

  const pickTpl = (t) => {
    setPicked(t);
    const s = parseTemplateSpec(t.components || []);
    setParams({ header: Array(s.headerParamCount).fill(''), body: Array(s.bodyParamCount).fill('') });
  };

  const spec = picked ? parseTemplateSpec(picked.components || []) : null;

  const send = async () => {
    if (!picked) return;
    Alert.alert('Confirm broadcast', `Send "${picked.name}" to ${preview.totalCount} recipient${preview.totalCount !== 1 ? 's' : ''}? Estimated cost ${formatINR(preview.estimatedCost || 0)}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send Now', style: 'destructive', onPress: async () => {
        setSending(true);
        try {
          const components = buildTemplateComponents(spec, { headerParams: params.header, bodyParams: params.body });
          await marketing.bulkSend({
            filters,
            templateName: picked.name,
            templateLanguage: picked.language,
            templateComponents: components,
            name: `Broadcast — ${new Date().toLocaleDateString('en-IN')}`,
          });
          toast.success('Broadcast queued');
          setTplOpen(false); setPicked(null); setPreview(null);
          loadCampaigns();
        } catch (e) { toast.error(e?.message || 'Send failed'); }
        finally { setSending(false); }
      } },
    ]);
  };

  const cancelCampaign = async (id) => {
    Alert.alert('Cancel campaign', 'Stop this broadcast?', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes, cancel', style: 'destructive', onPress: async () => {
        try { await marketing.cancelCampaign(id); toast.success('Cancelled'); loadCampaigns(); }
        catch (e) { toast.error(e?.message || 'Could not cancel'); }
      } },
    ]);
  };

  return (
    <Screen scroll>
      <PageHeader title="Broadcast" subtitle="Bulk WhatsApp template send" back />

      <Card>
        <View style={s.cardHead}><Megaphone size={16} color={palette.primary[600]} /><Text style={s.cardTitle}>Pick Recipients</Text></View>

        <Text style={s.label}>Audience</Text>
        <View style={s.chipsWrap}>
          {FILTER_TYPES.map(f => {
            const on = filterType === f.key;
            return <Pressable key={f.key} onPress={() => { setFilterType(f.key); setPreview(null); }} style={[s.chip, on && s.chipOn]}><Text style={[s.chipText, on && s.chipTextOn]}>{f.label}</Text></Pressable>;
          })}
        </View>

        {filterType === 'city' ? (
          <>
            <Text style={s.label}>City</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing[3] }} contentContainerStyle={{ paddingHorizontal: spacing[3], gap: spacing[2] }}>
              {cities.map(c => (
                <Pressable key={c._id} onPress={() => { setCityId(c._id); setPreview(null); }} style={[s.chip, cityId === c._id && s.chipOn]}>
                  <Text style={[s.chipText, cityId === c._id && s.chipTextOn]}>{c.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : filterType === 'trek' ? (
          <>
            <Text style={s.label}>Trek</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing[3] }} contentContainerStyle={{ paddingHorizontal: spacing[3], gap: spacing[2] }}>
              {treks.map(t => (
                <Pressable key={t._id} onPress={() => { setTrekId(t._id); setPreview(null); }} style={[s.chip, trekId === t._id && s.chipOn]}>
                  <Text style={[s.chipText, trekId === t._id && s.chipTextOn]}>{t.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : filterType === 'booking' ? (
          <>
            <Text style={s.label}>Booking Status</Text>
            <View style={s.chipsWrap}>
              {BOOKING_STATUSES.map(st => (
                <Pressable key={st} onPress={() => { setBookingStatus(st); setPreview(null); }} style={[s.chip, bookingStatus === st && s.chipOn]}>
                  <Text style={[s.chipText, bookingStatus === st && s.chipTextOn]}>{st}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Pressable onPress={doPreview} disabled={loadingPreview} style={[s.previewBtn, loadingPreview && { opacity: 0.7 }]}>
          {loadingPreview ? <ActivityIndicator color={palette.primary[600]} /> : <><Users size={15} color={palette.primary[600]} /><Text style={s.previewText}>Preview Recipients</Text></>}
        </Pressable>

        {preview ? (
          <View style={s.previewBox}>
            <View style={s.previewRow}><Users size={14} color={palette.primary[600]} /><Text style={s.previewVal}>{preview.totalCount || 0}</Text><Text style={s.previewLbl}>recipients</Text></View>
            <View style={s.previewRow}><Wallet size={14} color={palette.amber[600]} /><Text style={s.previewVal}>{formatINR(preview.estimatedCost || 0)}</Text><Text style={s.previewLbl}>est. cost</Text></View>
            <Text style={s.previewMeta}>Today: {preview.dailySentToday || 0}/{preview.dailyLimit || '∞'} sent · ₹{preview.costPerMessage}/msg</Text>
            <Pressable onPress={openTemplates} style={s.nextBtn}><FileText size={15} color="#fff" /><Text style={s.nextText}>Pick Template & Send</Text></Pressable>
          </View>
        ) : null}
      </Card>

      {/* Campaign history */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Recent broadcasts</Text>
        {campaignsLoading ? <ActivityIndicator color={palette.primary[600]} style={{ paddingVertical: spacing[3] }} />
          : campaigns.length === 0 ? <Text style={s.empty}>No broadcasts yet.</Text>
          : campaigns.map(c => (
            <View key={c._id} style={s.campCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.campName} numberOfLines={1}>{c.name || c.templateName}</Text>
                <Text style={s.campMeta}>{c.totalRequested || 0} requested · {c.sent || 0} sent · {c.failed || 0} failed</Text>
                <Text style={s.campTime}>{c.createdAt ? new Date(c.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</Text>
              </View>
              <View style={[s.campStatus, statusToneFor(c.status)]}><Text style={s.campStatusText}>{c.status || 'sent'}</Text></View>
              {c.status === 'pending' || c.status === 'sending' ? (
                <Pressable onPress={() => cancelCampaign(c._id)} hitSlop={6} style={s.cancelBtn}><Text style={s.cancelText}>Cancel</Text></Pressable>
              ) : null}
            </View>
          ))}
      </View>

      {/* Template picker / sender */}
      <RNModal visible={tplOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setTplOpen(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setTplOpen(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>{picked ? 'Fill template' : 'Pick a template'}</Text>
              <Pressable onPress={() => setTplOpen(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>

            {tplLoading ? (
              <View style={{ padding: spacing[6], alignItems: 'center' }}><ActivityIndicator color={palette.primary[600]} /></View>
            ) : !picked ? (
              <ScrollView style={{ maxHeight: 360 }}>
                {templates.length === 0 ? (
                  <Text style={bs.empty}>No approved templates available.</Text>
                ) : templates.map((t, i) => {
                  const sp = parseTemplateSpec(t.components || []);
                  const bodyC = (t.components || []).find(c => (c.type || '').toUpperCase() === 'BODY');
                  return (
                    <Pressable key={`${t.name}-${i}`} onPress={() => pickTpl(t)} style={bs.tplRow}>
                      <Text style={bs.tplName}>{t.name}</Text>
                      {bodyC?.text ? <Text style={bs.tplBody} numberOfLines={2}>{bodyC.text}</Text> : null}
                      <Text style={bs.tplMeta}>{t.language} · {totalParamCount(sp)} param{totalParamCount(sp) !== 1 ? 's' : ''}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                <Text style={bs.preview}>{spec.bodyText || picked.name}</Text>
                {spec.headerMediaFormat ? <View style={bs.warn}><AlertTriangle size={13} color={palette.amber[600]} /><Text style={bs.warnText}>{spec.headerMediaFormat} header not supported on mobile yet.</Text></View> : null}
                {Array.from({ length: spec.headerParamCount }, (_, i) => (
                  <View key={`h${i}`}><Text style={bs.label}>Header value {i + 1}</Text>
                    <TextInput style={bs.input} value={params.header[i] || ''} onChangeText={(t) => setParams(p => { const h = [...p.header]; h[i] = t; return { ...p, header: h }; })} placeholderTextColor={colors.textDisabled} /></View>
                ))}
                {Array.from({ length: spec.bodyParamCount }, (_, i) => (
                  <View key={`b${i}`}><Text style={bs.label}>{`{{${i + 1}}}`} value</Text>
                    <TextInput style={bs.input} value={params.body[i] || ''} onChangeText={(t) => setParams(p => { const b = [...p.body]; b[i] = t; return { ...p, body: b }; })} placeholderTextColor={colors.textDisabled} /></View>
                ))}
                <Pressable onPress={() => setPicked(null)} style={bs.back}><Text style={bs.backText}>← Choose another template</Text></Pressable>
              </ScrollView>
            )}

            {picked ? (
              <Pressable onPress={send} disabled={sending} style={[bs.sendBtn, sending && { opacity: 0.7 }]}>
                {sending ? <ActivityIndicator color="#fff" /> : <><Send size={16} color="#fff" /><Text style={bs.sendText}>Send to {preview?.totalCount || 0}</Text></>}
              </Pressable>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

function statusToneFor(status) {
  const v = (status || '').toLowerCase();
  if (v === 'completed' || v === 'sent') return { backgroundColor: palette.primary[50] };
  if (v === 'pending' || v === 'sending') return { backgroundColor: palette.amber[50] };
  if (v === 'failed' || v === 'cancelled') return { backgroundColor: palette.red[50] };
  return { backgroundColor: palette.slate[100] };
}

const s = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[2] },
  cardTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  chipOn: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  chipText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600', textTransform: 'capitalize' },
  chipTextOn: { color: palette.primary[700], fontWeight: '800' },

  previewBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[4], paddingVertical: spacing[3], borderRadius: radius.lg, backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200] },
  previewText: { fontSize: typography.size.sm, fontWeight: '700', color: palette.primary[700] },
  previewBox: { marginTop: spacing[3], padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg, gap: spacing[2] },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewVal: { fontSize: typography.size.lg, fontWeight: '800', color: colors.text },
  previewLbl: { fontSize: typography.size.xs, color: colors.textMuted },
  previewMeta: { fontSize: typography.size['2xs'], color: colors.textSubtle },
  nextBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[2], paddingVertical: spacing[3], borderRadius: radius.lg, backgroundColor: palette.primary[600] },
  nextText: { fontSize: typography.size.sm, fontWeight: '800', color: '#fff' },

  section: { marginTop: spacing[5] },
  sectionTitle: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing[2] },
  empty: { fontSize: typography.size.sm, color: colors.textSubtle, paddingVertical: spacing[3] },
  campCard: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], marginBottom: spacing[2], ...shadow.xs },
  campName: { fontSize: typography.size.sm, fontWeight: '700', color: colors.text },
  campMeta: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 2 },
  campTime: { fontSize: 9, color: colors.textSubtle, marginTop: 1 },
  campStatus: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  campStatusText: { fontSize: 9, fontWeight: '800', color: colors.text, textTransform: 'uppercase' },
  cancelBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, backgroundColor: palette.red[50] },
  cancelText: { fontSize: 9, fontWeight: '700', color: palette.red[600] },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '88%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  empty: { fontSize: typography.size.sm, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing[6] },
  tplRow: { paddingVertical: spacing[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderMuted },
  tplName: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text, fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  tplBody: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 3, lineHeight: 17 },
  tplMeta: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 3 },
  preview: { fontSize: typography.size.sm, color: colors.text, backgroundColor: colors.bgMuted, padding: spacing[3], borderRadius: radius.lg, lineHeight: 20, marginTop: spacing[2] },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing[2], padding: spacing[2], backgroundColor: palette.amber[50], borderRadius: radius.md },
  warnText: { fontSize: typography.size['2xs'], color: palette.amber[700] },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  back: { marginTop: spacing[3] },
  backText: { fontSize: typography.size.xs, color: palette.primary[600], fontWeight: '700' },
  sendBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  sendText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
