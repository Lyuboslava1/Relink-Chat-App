import { getAuth} from "firebase/auth";
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database"; 

const firebaseConfig = {
  apiKey: "AIzaSyC37dHVfMhAkq0Sg_TrTCq2ggkAEWQnsoY",
  authDomain: "relink-app-af100.firebaseapp.com",
  databaseURL: "https://relink-app-af100-default-rtdb.firebaseio.com",
  projectId: "relink-app-af100",
  storageBucket: "relink-app-af100.firebasestorage.app",
  messagingSenderId: "130428234410",
  appId: "1:130428234410:web:7c91bf4a58871e4148fed3",
  measurementId: "G-Y397V7C05M"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const db = getDatabase(app);

