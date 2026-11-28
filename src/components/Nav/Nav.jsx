import { NavLink } from "react-router-dom";
import { useContext } from "react";
import { AppContext } from "../../state/app.context";
import logo from "../../assets/logo.png";
import './Nav.css';

export function Nav() {
    const { user } = useContext(AppContext);

    return (
        <nav className="navbar-container">
            <div className="navbar-brand-section">
                <NavLink to={user ? "/home" : "/"} className="navbar-logo-link">
                    <img
                        src={logo} 
                        alt="Logo"
                        className="navbar-logo-img"
                    />
                </NavLink>
            </div>
        </nav>
    );
}
