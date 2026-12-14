import { AppRegistry, Platform } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import RNCallKeep from 'react-native-callkeep';
import 'expo-router/entry'; // This initializes Expo Router and loads the UI

const callKeepOptions = {
  ios: {
    appName: 'TrekOps',
  },
  android: {
    alertTitle: 'Permissions required',
    alertDescription: 'This application needs to access your phone accounts',
    cancelButton: 'Cancel',
    okButton: 'ok',
    imageName: 'phone_account_icon',
    additionalPermissions: [],
    selfManaged: false, // Use Android's native TelecomManager UI to wake the device
    foregroundService: {
      channelId: 'com.trekops.mobile.callkeep',
      channelName: 'Foreground service for my app',
      notificationTitle: 'TrekOps is running in background',
    },
  }
};

RNCallKeep.setup(callKeepOptions);
RNCallKeep.setAvailable(true);

messaging().setBackgroundMessageHandler(async remoteMessage => {
  console.log('Message handled in the background/killed state!', remoteMessage);
  if (remoteMessage.data?.type === 'incoming_call') {
    const { callId, callerName, callerPhone } = remoteMessage.data;
    RNCallKeep.displayIncomingCall(callId, callerPhone, callerName || callerPhone, 'number', false);
    
    if (Platform.OS === 'android') {
      // Wakes up the screen and brings the app to the foreground so the IncomingCallModal is visible!
      RNCallKeep.backToForeground();
    }
  }
});
