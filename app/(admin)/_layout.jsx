import { Redirect, Tabs } from 'expo-router';
import { CalendarDays, LayoutDashboard, MessageSquare, MoreHorizontal, Ticket } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { AnimatedTabBar } from '../../src/components/ui/AnimatedTabBar';

export default function AdminLayout() {
  const { isAuthenticated, isAdmin, bootstrapping } = useAuth();
  if (bootstrapping) return null;
  if (!isAuthenticated) return <Redirect href="/auth/login" />;
  if (!isAdmin) return <Redirect href="/(customer)/treks" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <AnimatedTabBar {...props} />}
      backBehavior="history"
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ color, size }) => <Ticket size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="departures"
        options={{
          title: 'Departures',
          tabBarIcon: ({ color, size }) => <CalendarDays size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color, size }) => <MessageSquare size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, size }) => <MoreHorizontal size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen name="bookings/[id]" options={{ href: null }} />
      <Tabs.Screen name="departures/[id]" options={{ href: null }} />
      <Tabs.Screen name="departures/form" options={{ href: null }} />
      <Tabs.Screen name="departures/participants/[id]" options={{ href: null }} />
      <Tabs.Screen name="guides" options={{ href: null }} />
      <Tabs.Screen name="finance" options={{ href: null }} />
      <Tabs.Screen name="payment-verification" options={{ href: null }} />
      <Tabs.Screen name="campaigns" options={{ href: null }} />
      <Tabs.Screen name="followup" options={{ href: null }} />
      <Tabs.Screen name="inquiries" options={{ href: null }} />
      <Tabs.Screen name="contacts" options={{ href: null }} />
      <Tabs.Screen name="integrations" options={{ href: null }} />
      <Tabs.Screen name="traffic" options={{ href: null }} />
      <Tabs.Screen name="broadcast" options={{ href: null }} />
      <Tabs.Screen name="referrals" options={{ href: null }} />
      <Tabs.Screen name="ai-logs" options={{ href: null }} />
      <Tabs.Screen name="customers" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="coupons" options={{ href: null }} />
      <Tabs.Screen name="cities" options={{ href: null }} />
      <Tabs.Screen name="treks" options={{ href: null }} />
      <Tabs.Screen name="treks/[id]" options={{ href: null }} />
      <Tabs.Screen name="treks/form" options={{ href: null }} />
    </Tabs>
  );
}
