import { HashRouter, Route, Routes } from 'react-router-dom'
import './App.css'
import { Nav } from './components/Nav/Nav.jsx'
import Landing  from './views/Landing/Landing.jsx'
import Register from './views/Register/Register.jsx'
import { useEffect, useState } from 'react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { AppContext } from './state/app.context.js'
import { auth } from './config/firebase-config.js'
import Login from './views/Login/Login.jsx'
import { getUserData } from './services/users.service.js'
import Home from './views/Home/Home.jsx'
import AllNotifications from './views/AllNotifications/AllNotifications.jsx'
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Authenticated from './hoc/Authenticated.jsx'
import Error from './views/404/Error.jsx'

function App() {
  const [appState, setAppState] = useState({
    user: null,
    userData: null,
  });
  const [user, loading] = useAuthState(auth);
  const [invitations, setInvitations] = useState([]);
  const [isDarkTheme, setIsDarkTheme] = useState(() => {
    return localStorage.getItem('appTheme') === 'dark';
});

useEffect(() => {
    const root = document.documentElement;

    root.classList.remove('theme-light', 'theme-dark');

    root.classList.add(isDarkTheme ? 'theme-dark' : 'theme-light');

    localStorage.setItem('appTheme', isDarkTheme ? 'dark' : 'light');
}, [isDarkTheme]);

  useEffect(() => {
    if (user) {
      setAppState(prevState => ({ ...prevState, user }));
    }
  }, [user]);

  useEffect(() => {
  if (!user) {
    setAppState(prev => ({ ...prev, userData: null }));
    return;
  }

  let cancelled = false;

  const fetchUserData = async () => {
    try {
      const data = await getUserData(user.uid);
      if (cancelled) return;

      if (!data) {
        console.warn("No profile found in the database for uid:", user.uid);
        return;
      }

      const userData = data[Object.keys(data)[0]];
      setAppState(prev => ({ ...prev, userData }));
    } catch (error) {
      if (!cancelled) toast.error(`Error fetching user data: ${error}`);
    }
  };

  fetchUserData();
  return () => { cancelled = true; };
}, [user]);




  if (loading) {
    return <div className="loading-container">
      <span className="loading loading-dots loading-lg"></span>
    </div>
      ;
  }

  return (
    <>
      <HashRouter>
        <AppContext.Provider value={{ ...appState, setAppState, invitations, setInvitations,  isDarkTheme,
    setIsDarkTheme }}>

          <ToastContainer stacked closeOnClick />

          {!user && <Nav />}

          <Routes>
            <Route path='/' element={<Landing />} />
            <Route path='/login' element={<Login />} />
            <Route path='/register' element={<Register />} />
            <Route path='/home' element={<Authenticated><Home /></Authenticated>} />
            <Route path='/notifications' element={<Authenticated><AllNotifications /></Authenticated>} />
            <Route path='*' element={<Error />} />
          </Routes>
        </AppContext.Provider>
      </HashRouter>
    </>
  );


}

export default App
