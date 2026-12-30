import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stayplus.app',
  appName: 'Stay+',
  webDir: 'www',
  server: {
    androidScheme: 'https'
  },
  "plugins": {
    "Camera": {
      "sync": true
    },
  "FirebaseAuthentication": {
  "skipNativeAuth": false,
  "providers": ["google.com", "facebook.com", "twitter.com", "phone"]
}

  }

};


export default config;

