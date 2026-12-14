// ⚠️ ഇത് നിങ്ങളുടെ പുതിയ Firebase പ്രോജക്ടിന്റെ വിവരങ്ങൾ ഉപയോഗിച്ച് മാറ്റുക.
// Firebase Console → Project settings → Your apps → Web app → Config ഇവിടെ നിന്ന് പകർത്താം.
window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
// സൂപ്പർ അഡ്മിൻ ആയി സജ്ജമാക്കേണ്ട ഇമെയിൽ (Firebase Authentication-ൽ ഒരു Email/Password യൂസർ ഉണ്ടാക്കിയ ശേഷം,
// Firestore-ൽ admins/<ആ യൂസറുടെ UID> എന്ന ഡോക്യുമെന്റിൽ role:"super" എന്ന് നൽകുക. README.md നോക്കുക.)
