/* Firebase configuration.
 *
 * While FIREBASE_CONFIG is null the app runs on a local store (this browser only)
 * and says so in the records screen. Once the project exists, replace the null
 * with the web app config from the Firebase console and the app switches to
 * Firestore + email/password sign-in automatically.
 */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyAnND5nomQYTD11WPEt5iHyjE4dAh_7Ho8",
  authDomain: "covid-x-ray-records.firebaseapp.com",
  projectId: "covid-x-ray-records",
  storageBucket: "covid-x-ray-records.firebasestorage.app",
  messagingSenderId: "801598537932",
  appId: "1:801598537932:web:fc8e99e0bdcaeb22dd8269"
};

/* Example of the shape the console gives you:
window.FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "<project>.firebaseapp.com",
  projectId: "<project>",
  storageBucket: "<project>.appspot.com",
  messagingSenderId: "...",
  appId: "..."
};
*/
