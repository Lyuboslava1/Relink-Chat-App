import React from 'react';
import { Link } from 'react-router-dom';
import './Landing.css';

export default function Landing() {
    return (
        <div className="landing-page-wrapper">
            <div className="landing-hero">
                <div className="landing-hero-overlay" aria-hidden="true" />
                <div className="landing-hero-content">
                    <section className="landing-content-box" aria-label="Welcome">
                        <div className="landing-main-col">
                            <span className="landing-subtitle">Relink Workspace</span>
                            <h1 className="landing-title">Unite your community</h1>
                            <p className="landing-description">
                                Where you can belong to a school club, a gaming group, or a worldwide art community. Where just you and a handful of friends can spend time together.
                            </p>
                            <div className="landing-actions">
                                <Link to="/register" className="landing-cta-btn">
                                    Register
                                </Link>
                                <Link to="/login" className="landing-secondary-btn">
                                    Log In
                                </Link>
                            </div>
                        </div>

                        <aside className="landing-showcase-col" aria-label="Highlights">
                            <div className="landing-highlight-item">
                                <span className="landing-highlight-dot" aria-hidden="true" />
                                <div>
                                    <strong className="landing-highlight-title">Dedicated spaces</strong>
                                    <p className="landing-highlight-text">
                                        Organize topics and teams without clutter.
                                    </p>
                                </div>
                            </div>
                            <div className="landing-highlight-item">
                                <span className="landing-highlight-dot" aria-hidden="true" />
                                <div>
                                    <strong className="landing-highlight-title">Focused conversations</strong>
                                    <p className="landing-highlight-text">
                                        Keep everyday chats clear and easy to follow.
                                    </p>
                                </div>
                            </div>
                        </aside>
                    </section>
                </div>
            </div>
        </div>
    );
}