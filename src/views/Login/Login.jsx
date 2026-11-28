import { useState, useContext } from "react";
import { useNavigate, NavLink } from "react-router-dom";
import { AppContext } from "../../state/app.context";
import { loginUser } from "../../services/auth.service.js";
import { getUserData } from "../../services/users.service.js";
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './Login.css';

export default function Login() {
    const { setAppState } = useContext(AppContext);
    const [user, setUser] = useState({ email: '', password: '' });
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const updateUser = prop => e => {
        setUser({ ...user, [prop]: e.target.value });
    };

    const login = async (e) => {
        e.preventDefault();
        const trimmedEmail = user.email.trim();

        if (!trimmedEmail || !user.password) {
            toast.error('Please enter both email and password!');
            return;
        }

        setLoading(true);

        try {
            const userDB = await loginUser(trimmedEmail, user.password);
            const userData = await getUserData(userDB.user.uid);

            setAppState({
                user: userDB.user,
                userData: userData,
            });

            localStorage.setItem('loggedUserData', JSON.stringify(userData));

            toast.success('Successfully logged in!');
            navigate('/home');
        } catch (error) {
            console.error("Login error details:", error);
            toast.error(error.message || 'Failed to log in. Please check your credentials.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page-wrapper">
            <main className="login-main">
                <div className="auth-nav-top">
                    <NavLink to="/" className="auth-back-btn" aria-label="Go back to landing page">
                        &#8592; Back
                    </NavLink>
                    <NavLink to="/register" className="login-alt-link">
                        Need an account?
                    </NavLink>
                </div>

                <div className="login-header-container">
                    <h2 className="login-title">Welcome back</h2>
                    <p className="login-subtitle">Sign in to continue to your workspace.</p>
                </div>

                <form onSubmit={login} className="login-form">
                    <div className="login-field">
                        <label className="login-label" htmlFor="email">Email address</label>
                        <div className="login-input-wrapper">
                            <input
                                id="email"
                                type="email"
                                required
                                placeholder="name@example.com"
                                value={user.email}
                                onChange={updateUser('email')}
                                className="login-input"
                                autoComplete="email"
                            />
                        </div>
                    </div>

                    <div className="login-field">
                        <label className="login-label" htmlFor="password">Password</label>
                        <div className="login-input-wrapper">
                            <input
                                id="password"
                                type="password"
                                required
                                placeholder="Enter your password"
                                value={user.password}
                                onChange={updateUser('password')}
                                className="login-input"
                                autoComplete="current-password"
                            />
                        </div>
                    </div>

                    <div className="login-submit-wrapper">
                        <button
                            type="submit"
                            disabled={loading}
                            className="login-submit-btn"
                        >
                            {loading ? 'Logging in...' : 'Log in'}
                        </button>
                    </div>
                </form>
            </main>
        </div>
    );
}