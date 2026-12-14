import { ApolloProvider } from '@apollo/client/react';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { apolloClient } from '../src/graphql/client';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import { SocketProvider } from '../src/context/SocketContext';
import { CompanyThemeProvider } from '../src/context/CompanyThemeContext';
import { CallProvider } from '../src/context/CallContext';
import { IncomingCallModal } from '../src/components/ui/IncomingCallModal';
import { ActiveCallScreen } from '../src/components/ui/ActiveCallScreen';


export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ApolloProvider client={apolloClient}>
          <AuthProvider>
            <SocketProvider>
              <CompanyThemeProvider>
                <CallProvider>
                  <ToastProvider>
                    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
                      <Stack.Screen name="index" />
                      <Stack.Screen name="auth/login" />
                      <Stack.Screen name="(admin)" />
                      <Stack.Screen name="(customer)" />
                    </Stack>

                    {/* Global call overlays — visible on top of any screen.
                        IncomingCallModal → ringing-in · ActiveCallScreen → dialing/in-call */}
                    <IncomingCallModal />
                    <ActiveCallScreen />
                  </ToastProvider>
                </CallProvider>
              </CompanyThemeProvider>
            </SocketProvider>
          </AuthProvider>
        </ApolloProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
