import './Error.css';
import { Link } from 'react-router-dom';

export default function Error() {
    return (
        <div className="error-page-container">
            <div className="error-content-box">
                <h1 className="error-code">404</h1>
                <p className="error-heading">
                    Oops! Page not found.
                </p>
                <div className="error-dots-loader">
                    <span></span>
                    <span></span>
                    <span></span>
                </div>
                <p className="error-description">
                    The page you are looking for doesn’t exist or has been moved.
                </p>
                <Link to="/" className="error-home-btn">
                    Go Back Home
                </Link>
            </div>
        </div>
    );
}