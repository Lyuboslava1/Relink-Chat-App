import { useState, useContext } from "react";
import { AppContext } from "../../state/app.context";
import { useNavigate, NavLink } from "react-router-dom";
import { MAX_USERNAME_LENGTH, MIN_USERNAME_LENGTH } from "../../common/constants";
import { getUserByEmail, getUserByUsername, createUserUsername } from "../../services/users.service";
import { registerUser } from "../../services/auth.service";
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './Register.css';

/**
 * Register component for handling new user sign-up and validation.
 */
export default function Register() {
    const [user, setUser] = useState({
        username: '',
        phone: '',
        email: '',
        password: '',
        confirmPassword: ''
    });
    const [loading, setLoading] = useState(false);
    const { setAppState } = useContext(AppContext);
    const navigate = useNavigate();

    const updateUser = prop => e => {
        setUser({
            ...user,
            [prop]: e.target.value,
        });
    };

    const register = async (e) => {
        e.preventDefault();

        const trimmedEmail = user.email.trim();
        const trimmedUsername = user.username.trim();
        const trimmedPhone = user.phone.trim();

        if (!trimmedEmail || !user.password) {
            toast.error('No credentials provided!');
            return;
        }
        if (user.password !== user.confirmPassword) {
            toast.error("Passwords do not match!");
            return;
        }

        if (trimmedUsername.length < MIN_USERNAME_LENGTH || trimmedUsername.length > MAX_USERNAME_LENGTH) {
            toast.error(`Username must be between ${MIN_USERNAME_LENGTH} and ${MAX_USERNAME_LENGTH} characters!`);
            return;
        }

        setLoading(true);

        try {
            const userEmailExists = await getUserByEmail(trimmedEmail);
            if (userEmailExists) {
                toast.warn(`User with email ${trimmedEmail} already exists!`);
                setLoading(false);
                return;
            }

            const userFromDB = await getUserByUsername(trimmedUsername);
            if (userFromDB) {
                toast.warn(`User "${trimmedUsername}" already exists!`);
                setLoading(false);
                return;
            }

            const credential = await registerUser(trimmedEmail, user.password.trim());

            const newUserData = {
                username: trimmedUsername,
                uid: credential.user.uid,
                email: trimmedEmail,
                phone: trimmedPhone
            };

            await createUserUsername(trimmedUsername, credential.user.uid, trimmedEmail, trimmedPhone);

            setAppState({ user: credential.user, userData: newUserData });
            localStorage.setItem('loggedUserData', JSON.stringify(newUserData));

            toast.success('Successfully registered!');
            navigate('/home');

        } catch (error) {
            console.error("Registration error:", error);
            toast.error(error.message || "Something went wrong during registration.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="register-page-wrapper">
            <main className="register-main">
                <div className="auth-nav-top">
                    <NavLink to="/" className="auth-back-btn" aria-label="Go back to landing page">
                        &#8592; Back
                    </NavLink>
                    <NavLink to="/login" className="register-alt-link">
                        Already have an account?
                    </NavLink>
                </div>

                <div className="register-header-container">
                    <div>
                        <h2 className="register-title">
                            Get started with Relink
                        </h2>
                        <p className="register-subtitle">
                            Create your account and join your team spaces.
                        </p>
                    </div>
                </div>

                <div className="register-form-container">
                    <form onSubmit={register} className="register-form">
                        <div className="register-row">
                            <div className="register-field">
                                <label htmlFor="username" className="register-label">Username</label>
                                <div className="register-input-wrapper">
                                    <input
                                        id="username"
                                        name="username"
                                        type="text"
                                        required
                                        autoComplete="username"
                                        placeholder="Your username"
                                        value={user.username}
                                        className="register-input"
                                        onChange={updateUser('username')}
                                    />
                                </div>
                            </div>

                            <div className="register-field">
                                <label htmlFor="phone" className="register-label">Phone</label>
                                <div className="register-input-wrapper">
                                    <input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        required
                                        placeholder="Phone number"
                                        value={user.phone}
                                        autoComplete="tel"
                                        className="register-input"
                                        onChange={updateUser('phone')}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="register-field">
                            <label htmlFor="email" className="register-label">Email address</label>
                            <div className="register-input-wrapper">
                                <input
                                    id="email"
                                    name="email"
                                    type="email"
                                    required
                                    placeholder="name@example.com"
                                    value={user.email}
                                    autoComplete="email"
                                    className="register-input"
                                    onChange={updateUser('email')}
                                />
                            </div>
                        </div>

                        <div className="register-row">
                            <div className="register-field">
                                <label htmlFor="password" className="register-label">Password</label>
                                <div className="register-input-wrapper">
                                    <input
                                        id="password"
                                        name="password"
                                        type="password"
                                        required
                                        autoComplete="new-password"
                                        placeholder="Create password"
                                        value={user.password}
                                        className="register-input"
                                        onChange={updateUser('password')}
                                    />
                                </div>
                            </div>

                            <div className="register-field">
                                <label htmlFor="confirmPassword" className="register-label">Confirm password</label>
                                <div className="register-input-wrapper">
                                    <input
                                        id="confirmPassword"
                                        name="confirmPassword"
                                        type="password"
                                        required
                                        autoComplete="new-password"
                                        placeholder="Repeat password"
                                        value={user.confirmPassword}
                                        className="register-input"
                                        onChange={updateUser('confirmPassword')}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="register-submit-wrapper">
                            <button
                                type="submit"
                                disabled={loading}
                                className={`register-submit-btn ${loading ? 'loading' : ''}`}
                            >
                                {loading ? 'Signing up...' : 'Create account'}
                            </button>
                        </div>
                    </form>
                </div>
            </main>
        </div>
    );
}