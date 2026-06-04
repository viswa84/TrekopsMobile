/**
 * Admin — Settings (Profile · Notifications · Company Profile · Workspace)
 *
 * • Profile: avatar upload + name/email/phone        → updateProfile
 * • Notifications: 6 editable toggles                → updateNotificationPrefs
 * • Company Profile (segmented: Brand/Contact/Bank/PDF&Legal) + logo upload
 *                                                     → updateCompanyProfile
 * Uploads via /api/upload + /api/company/upload-logo (return { url }).
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  Building2, Camera, CreditCard, FileText, Mail, MapPin, Phone as PhoneIcon, Save, User as UserIcon,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Card from '../../src/components/ui/Card';
import Avatar from '../../src/components/ui/Avatar';
import { useAuth } from '../../src/context/AuthContext';
import { useToast } from '../../src/context/ToastContext';
import { ME, GET_COMPANY_PROFILE } from '../../src/graphql/queries';
import { UPDATE_PROFILE, UPDATE_NOTIFICATION_PREFS, UPDATE_COMPANY_PROFILE } from '../../src/graphql/mutations';
import { uploadFile } from '../../src/lib/upload';
import { colors, palette, radius, spacing, typography } from '../../src/theme';

const NOTIF = [
  { key: 'newBooking', label: 'New booking' },
  { key: 'paymentReceived', label: 'Payment received' },
  { key: 'batchFull', label: 'Departure batch full' },
  { key: 'cancelation', label: 'Cancellations' },
  { key: 'lowSeats', label: 'Low seats remaining' },
  { key: 'marketing', label: 'Marketing updates' },
];

const COMPANY_TABS = [
  { key: 'brand', label: 'Brand', icon: Building2 },
  { key: 'contact', label: 'Contact', icon: MapPin },
  { key: 'bank', label: 'Bank', icon: CreditCard },
  { key: 'pdf', label: 'PDF & Legal', icon: FileText },
];

// fields per company tab: [stateKey, label, { multiline, keyboard }]
const COMPANY_FIELDS = {
  brand: [
    ['companyName', 'Company Name'],
    ['tagline', 'Tagline'],
    ['establishedYear', 'Established Year', { keyboard: 'numeric' }],
    ['registrationNumber', 'Registration No.'],
    ['gstNumber', 'GST Number'],
    ['aboutUs', 'About Us', { multiline: true }],
  ],
  contact: [
    ['email', 'Email', { keyboard: 'email-address' }],
    ['phone', 'Phone', { keyboard: 'phone-pad' }],
    ['altPhone', 'Alternate Phone', { keyboard: 'phone-pad' }],
    ['businessWhatsappNumber', 'WhatsApp Number', { keyboard: 'phone-pad' }],
    ['website', 'Website'],
    ['addressLine1', 'Address Line 1'],
    ['addressLine2', 'Address Line 2'],
    ['city', 'City'],
    ['state', 'State'],
    ['pincode', 'Pincode', { keyboard: 'numeric' }],
  ],
  bank: [
    ['bankName', 'Bank Name'],
    ['accountHolderName', 'Account Holder'],
    ['accountNumber', 'Account Number'],
    ['ifscCode', 'IFSC Code'],
    ['branchName', 'Branch'],
  ],
  pdf: [
    ['pdfFooterText', 'PDF Footer Text', { multiline: true }],
    ['termsAndConditions', 'Terms & Conditions', { multiline: true }],
    ['cancellationPolicy', 'Cancellation Policy', { multiline: true }],
  ],
};

const COMPANY_KEYS = [
  'companyName', 'tagline', 'establishedYear', 'registrationNumber', 'gstNumber', 'panNumber', 'aboutUs',
  'email', 'phone', 'altPhone', 'businessWhatsappNumber', 'website',
  'addressLine1', 'addressLine2', 'city', 'state', 'country', 'pincode',
  'bankName', 'accountHolderName', 'accountNumber', 'ifscCode', 'branchName',
  'pdfFooterText', 'termsAndConditions', 'cancellationPolicy',
  'logoUrl', 'primaryColor', 'secondaryColor',
];

function Field({ label, value, onChange, multiline, keyboard }) {
  return (
    <View style={{ marginBottom: spacing[3] }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={[s.input, multiline && { minHeight: 80, textAlignVertical: 'top' }]}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        keyboardType={keyboard || 'default'}
        autoCapitalize={keyboard === 'email-address' ? 'none' : 'sentences'}
        placeholderTextColor={colors.textDisabled}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const { data } = useQuery(ME);
  const { data: cpData } = useQuery(GET_COMPANY_PROFILE, { fetchPolicy: 'cache-and-network' });
  const me = data?.me || user;

  const [updateProfile, { loading: savingProfile }] = useMutation(UPDATE_PROFILE);
  const [updatePrefs, { loading: savingPrefs }] = useMutation(UPDATE_NOTIFICATION_PREFS);
  const [updateCompany, { loading: savingCompany }] = useMutation(UPDATE_COMPANY_PROFILE, {
    refetchQueries: [{ query: GET_COMPANY_PROFILE }],
  });

  /* profile */
  const [profile, setProfile] = useState({ name: '', email: '', phone: '', avatar: '' });
  const [avatarBusy, setAvatarBusy] = useState(false);
  useEffect(() => {
    if (me) setProfile({ name: me.name || '', email: me.email || '', phone: me.phone || '', avatar: me.avatar || '' });
  }, [me]);

  /* notifications */
  const [prefs, setPrefs] = useState({});
  useEffect(() => { if (me?.notificationPrefs) setPrefs({ ...me.notificationPrefs }); }, [me]);

  /* company */
  const [company, setCompany] = useState({});
  const [companyTab, setCompanyTab] = useState('brand');
  const [logoBusy, setLogoBusy] = useState(false);
  useEffect(() => {
    const p = cpData?.getCompanyProfile;
    if (!p) return;
    const next = {};
    COMPANY_KEYS.forEach(k => { next[k] = p[k] != null ? String(p[k]) : ''; });
    setCompany(next);
  }, [cpData]);

  /* ── handlers ── */
  const saveProfile = async () => {
    try {
      const { data: res } = await updateProfile({ variables: { input: { name: profile.name, email: profile.email, phone: profile.phone, avatar: profile.avatar } } });
      await updateUser(res.updateProfile);
      toast.success('Profile updated');
    } catch (e) { toast.error(e?.message || 'Update failed'); }
  };

  const changeAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error('Photo permission denied');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled) return;
    setAvatarBusy(true);
    try {
      const url = await uploadFile({ uri: r.assets[0].uri, name: 'avatar.jpg', mimeType: 'image/jpeg' }, { folder: 'avatars' });
      setProfile(p => ({ ...p, avatar: url }));
      const { data: res } = await updateProfile({ variables: { input: { name: profile.name, email: profile.email, phone: profile.phone, avatar: url } } });
      await updateUser(res.updateProfile);
      toast.success('Photo updated');
    } catch (e) { toast.error(e?.message || 'Upload failed'); }
    finally { setAvatarBusy(false); }
  };

  const savePrefs = async () => {
    try {
      const input = {};
      NOTIF.forEach(n => { input[n.key] = !!prefs[n.key]; });
      await updatePrefs({ variables: { input } });
      toast.success('Preferences saved');
    } catch (e) { toast.error(e?.message || 'Could not save'); }
  };

  const changeLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error('Photo permission denied');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    setLogoBusy(true);
    try {
      const url = await uploadFile({ uri: r.assets[0].uri, name: 'logo.png', mimeType: 'image/png' }, { endpoint: '/api/company/upload-logo' });
      setCompany(c => ({ ...c, logoUrl: url }));
      toast.success('Logo uploaded — tap Save to apply');
    } catch (e) { toast.error(e?.message || 'Upload failed'); }
    finally { setLogoBusy(false); }
  };

  const saveCompany = async () => {
    try {
      const input = {};
      COMPANY_KEYS.forEach(k => {
        if (k === 'establishedYear') input[k] = company[k] ? parseInt(company[k], 10) : null;
        else input[k] = company[k] || '';
      });
      await updateCompany({ variables: { input } });
      toast.success('Company profile saved');
    } catch (e) { toast.error(e?.message || 'Could not save'); }
  };

  const setC = (k) => (v) => setCompany(c => ({ ...c, [k]: v }));

  return (
    <Screen scroll>
      <PageHeader title="Settings" subtitle="Account, company & preferences" back />

      {/* Profile */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4] }}>
          <Pressable onPress={changeAvatar} style={{ position: 'relative' }}>
            <Avatar name={profile.name || me?.username} uri={profile.avatar} size={64} />
            <View style={s.avatarBadge}>
              {avatarBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={13} color="#fff" />}
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Profile</Text>
            <Text style={s.sub}>Tap the photo to change it</Text>
          </View>
        </View>
        <Field label="Full name" value={profile.name} onChange={(t) => setProfile({ ...profile, name: t })} />
        <Field label="Email" value={profile.email} onChange={(t) => setProfile({ ...profile, email: t })} keyboard="email-address" />
        <Field label="Phone" value={profile.phone} onChange={(t) => setProfile({ ...profile, phone: t })} keyboard="phone-pad" />
        <SaveBtn onPress={saveProfile} loading={savingProfile} label="Save profile" />
      </Card>

      {/* Notifications */}
      <Card style={{ marginTop: spacing[4] }}>
        <Text style={s.title}>Notifications</Text>
        <View style={{ marginTop: spacing[2] }}>
          {NOTIF.map(n => (
            <View key={n.key} style={s.prefRow}>
              <Text style={s.prefLabel}>{n.label}</Text>
              <Switch
                value={!!prefs[n.key]}
                onValueChange={(v) => setPrefs(p => ({ ...p, [n.key]: v }))}
                trackColor={{ true: palette.primary[500] }}
              />
            </View>
          ))}
        </View>
        <SaveBtn onPress={savePrefs} loading={savingPrefs} label="Save preferences" />
      </Card>

      {/* Company profile */}
      <Card style={{ marginTop: spacing[4] }}>
        <Text style={s.title}>Company Profile</Text>

        {/* logo */}
        <View style={s.logoRow}>
          <Pressable onPress={changeLogo} style={s.logoBox}>
            {company.logoUrl ? (
              <Image source={{ uri: company.logoUrl }} style={s.logoImg} resizeMode="contain" />
            ) : (
              <Building2 size={26} color={colors.textSubtle} />
            )}
            <View style={s.logoBadge}>
              {logoBusy ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={12} color="#fff" />}
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.logoTitle}>Company logo</Text>
            <Text style={s.sub}>Shown on invoices & PDFs. Tap to upload.</Text>
          </View>
        </View>

        {/* segmented tabs */}
        <View style={s.segment}>
          {COMPANY_TABS.map(t => {
            const active = companyTab === t.key;
            return (
              <Pressable key={t.key} onPress={() => setCompanyTab(t.key)} style={[s.segItem, active && s.segItemActive]}>
                <t.icon size={13} color={active ? palette.primary[700] : colors.textMuted} />
                <Text style={[s.segText, active && s.segTextActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* fields for active tab */}
        <View style={{ marginTop: spacing[3] }}>
          {COMPANY_FIELDS[companyTab].map(([key, label, opts]) => (
            <Field key={key} label={label} value={company[key] || ''} onChange={setC(key)} multiline={opts?.multiline} keyboard={opts?.keyboard} />
          ))}
        </View>

        <SaveBtn onPress={saveCompany} loading={savingCompany} label="Save company profile" />
      </Card>

      {/* Workspace (read-only) */}
      {me?.companyName ? (
        <Card style={{ marginTop: spacing[4], marginBottom: spacing[6] }}>
          <Text style={s.title}>Workspace</Text>
          <View style={s.kv}><Text style={s.k}>Company</Text><Text style={s.v}>{me.companyName}</Text></View>
          <View style={s.kv}><Text style={s.k}>Code</Text><Text style={s.v}>{me.companyCode}</Text></View>
          <View style={s.kv}><Text style={s.k}>Role</Text><Text style={s.v}>{me.role}</Text></View>
        </Card>
      ) : null}
    </Screen>
  );
}

function SaveBtn({ onPress, loading, label }) {
  return (
    <Pressable onPress={onPress} disabled={loading} style={({ pressed }) => [s.saveBtn, (loading || pressed) && { opacity: 0.8 }]}>
      {loading ? <ActivityIndicator color="#fff" size="small" /> : <Save size={16} color="#fff" />}
      <Text style={s.saveText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  title: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  sub: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 },

  fieldLabel: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },

  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing[2] },
  prefLabel: { fontSize: typography.size.sm, color: colors.text },

  avatarBadge: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bgElevated },

  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginVertical: spacing[3] },
  logoBox: { width: 64, height: 64, borderRadius: radius.lg, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  logoImg: { width: 56, height: 56, borderRadius: radius.md },
  logoBadge: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bgElevated },
  logoTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },

  segment: { flexDirection: 'row', backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: 3, gap: 3 },
  segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: spacing[2], borderRadius: radius.md },
  segItemActive: { backgroundColor: colors.bgElevated },
  segText: { fontSize: typography.size['2xs'], fontWeight: '600', color: colors.textMuted },
  segTextActive: { color: palette.primary[700], fontWeight: '800' },

  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[3], borderRadius: radius.xl, marginTop: spacing[3] },
  saveText: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: '#fff' },

  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing[2] },
  k: { fontSize: typography.size.sm, color: colors.textMuted },
  v: { fontSize: typography.size.sm, color: colors.text, fontWeight: typography.weight.semibold },
});
