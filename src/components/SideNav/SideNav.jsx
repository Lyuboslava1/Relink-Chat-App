import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useNavigate } from "react-router-dom";
import { onValue } from "firebase/database";
import SearchUser from "../SearchUser/SearchUser";
import TextChannelsSection from "../TextChannelsSection/TextChannelsSection";
import TeamSwitcher from "../TeamSwitcher/TeamSwitcher";
import { logoutUser } from "../../services/auth.service";
import { invitationsQuery } from "../../services/invitations.service.js";
import { AppContext } from "../../state/app.context";
import Profile from "../../views/Profile/Profile";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { defaultPhotoUrl } from "../../common/constants.js";
import { trackUserPresence, setUserOffline } from "../../services/users.service";
import PresenceDot from "../PresenceDot/PresenceDot";
import "./SideNav.css";

import { Sparkles } from "lucide-react";

const BellIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 16a2 2 0 0 0 1.985-1.75h-3.97A2 2 0 0 0 8 16zm.104-14.247a.5.5 0 0 1 .633.057A5.022 5.022 0 0 1 13 6c0 .628.134 1.197.359 1.75.228.561.539 1.098.875 1.591.18.27.366.545.535.841.172.301.327.623.45.987.124.366.18.768.18 1.248H0c0-.48.056-.882.18-1.248.123-.364.278-.686.45-.987.169-.296.355-.571.535-.84.336-.494.647-1.03.875-1.592A5.978 5.978 0 0 0 3 6c0-1.512.572-2.904 1.614-3.966a.5.5 0 0 1 .633-.057c.682.483 1.55.773 2.527.773s1.845-.29 2.527-.773z" />
    </svg>
);

export default function SideNav({
    team,
    onSelectChannel,
    collapsed = false,
    onToggleCollapse,
    onOpenAI,
    hasActiveChat = false,
}) {
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [dmUnread, setDmUnread] = useState(0);

    const [tab, setTab] = useState(() => {
        try {
            return localStorage.getItem("sidebarTab") === "messages" ? "messages" : "channels";
        } catch {
            return "channels";
        }
    });

    const {
        user,
        setAppState,
        userData,
        invitations,
        setInvitations,
        isDarkTheme,
        setIsDarkTheme,
    } = useContext(AppContext);
    const navigate = useNavigate();

    const toggleTheme = () => {
        setIsDarkTheme(prev => !prev);
    };

    
    useEffect(() => {
        if (!userData?.username) return;

        const unsubscribe = trackUserPresence(userData.username, () => {});
        return () => unsubscribe();
    }, [userData?.username]);


    useEffect(() => {
        if (!userData?.email) return undefined;

        const unsubscribe = onValue(
            invitationsQuery(userData.email.toLowerCase()),
            (snapshot) => {
                const data = snapshot.val();
                const pending = data
                    ? Object.values(data).filter((invite) => invite.status === "pending")
                    : [];
                setInvitations(pending);
            }
        );

        return () => unsubscribe();
    }, [userData?.email, setInvitations]);

    const invitationsCount = invitations?.length || 0;

    const openChat = onSelectChannel || ((chat) => {
        if (!chat) return;

        try {
            sessionStorage.setItem("selectedChat", JSON.stringify(chat));
        } catch {
            // ignore
        }

        navigate("/home");
    });

   
    const logout = async () => {
        const confirmLogout = window.confirm("Are you sure you want to logout?");
        if (!confirmLogout) return;

        try {
            if (userData?.username) {
                await setUserOffline(userData.username);
            }

            await logoutUser();

            localStorage.clear();
            sessionStorage.clear();

            setAppState({ user: null, userData: null });
            navigate("/");
        } catch (error) {
            toast.error(`Logout failed: ${error.message || error}`);
        }
    };

    useEffect(() => {
        try {
            localStorage.setItem("sidebarTab", tab);
        } catch {
            // ignore
        }
    }, [tab]);

  
    useEffect(() => {
        if (!isProfileModalOpen) return;

        const handleKeyDown = (e) => {
            if (e.key === "Escape") setIsProfileModalOpen(false);
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isProfileModalOpen]);

    const bellButton = (
        <button
            type="button"
            className="sn-icon-btn sn-bell"
            onClick={() => navigate("/notifications")}
            title="Invitations"
            aria-label={invitationsCount > 0 ? `Invitations, ${invitationsCount} new` : "Invitations"}
        >
            <BellIcon />
            {invitationsCount > 0 && (
                <span className="sn-badge">
                    {invitationsCount > 99 ? "99+" : invitationsCount}
                </span>
            )}
        </button>
    );

    return (
        <div className="sidenav">
            {/* Team menu */}
            <div className="sn-head">
                <TeamSwitcher team={team} />
            </div>

            {/* Sidebar tabs */}
            <div className="sn-tabs" role="group" aria-label="Sidebar sections">
                <button
                    type="button"
                    className={`sn-tab ${tab === "channels" ? "is-active" : ""}`}
                    aria-pressed={tab === "channels"}
                    onClick={() => setTab("channels")}
                >
                    Channels
                </button>

                <button
                    type="button"
                    className={`sn-tab ${tab === "messages" ? "is-active" : ""}`}
                    aria-pressed={tab === "messages"}
                    onClick={() => setTab("messages")}
                    aria-label={dmUnread > 0 ? `Messages, ${dmUnread} unread` : "Messages"}
                >
                    Messages
                    {dmUnread > 0 && (
                        <span className="sn-tab-badge">
                            {dmUnread > 99 ? "99+" : dmUnread}
                        </span>
                    )}
                </button>
            </div>

            
            <div className="sn-panel sn-channels" hidden={tab !== "channels"}>
                <TextChannelsSection team={team} onSelectChannel={openChat} />
            </div>

            
            <div className="sn-panel" hidden={tab !== "messages"}>
                <div className="sn-search">
                    <SearchUser mode="search" onOpenChat={openChat} />
                </div>

                <div className="sn-dms">
                    <SearchUser mode="direct" onOpenChat={openChat} onUnreadChange={setDmUnread} />
                </div>
            </div>

            {onOpenAI && (
                <button
                    type="button"
                    className={`sn-ai-assistant ${collapsed ? "collapsed" : ""}`}
                    onClick={onOpenAI}
                    disabled={!hasActiveChat}
                    title={hasActiveChat ? "Open AI Assistant" : "Open a chat to use AI Assistant"}
                    aria-label="Open AI Assistant"
                >
                    <Sparkles size={19} />
                    <span>AI Assistant</span>
                    <span className="sn-ai-badge"></span>
                </button>
            )}

            
            <div className="sn-user">
                <button
                    type="button"
                    onClick={() => setIsProfileModalOpen(true)}
                    aria-label="Change profile information"
                    title="Change profile information"
                    className="sn-avatar-btn"
                >
                    <div className="sn-avatar-wrap">
                        <img
                            src={userData?.photoURL || user?.photoURL || defaultPhotoUrl}
                            alt=""
                            className="sn-avatar"
                        />

                        <PresenceDot username={userData?.username} />
                    </div>
                </button>

                <div className="sn-user-info">
                    <div className="sn-username">{userData?.username}</div>
                    <div className="sn-email">{userData?.email}</div>
                </div>

                <button
                    type="button"
                    className="sn-icon-btn"
                    onClick={toggleTheme}
                    title={isDarkTheme ? "Switch to pastel theme" : "Switch to dark theme"}
                    aria-label="Toggle theme"
                >
                    {isDarkTheme ? "☀️" : "🌙"}
                </button>

                {bellButton}

                <button
                    type="button"
                    onClick={logout}
                    title="Logout"
                    aria-label="Logout"
                    className="sn-icon-btn sn-logout"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                        <path fillRule="evenodd" d="M10 12.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 .5.5v2a.5.5 0 0 0 1 0v-2A1.5 1.5 0 0 0 9.5 2h-8A1.5 1.5 0 0 0 0 3.5v9A1.5 1.5 0 0 0 1.5 14h8a1.5 1.5 0 0 0 1.5-1.5v-2a.5.5 0 0 0-1 0z" />
                        <path fillRule="evenodd" d="M15.854 8.354a.5.5 0 0 0 0-.708l-3-3a.5.5 0 0 0-.708.708L14.293 7.5H5.5a.5.5 0 0 0 0 1h8.793l-2.147 2.146a.5.5 0 0 0 .708.708z" />
                    </svg>
                </button>
            </div>

            
            {isProfileModalOpen && (
                <div
                    className="sn-modal-overlay"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) setIsProfileModalOpen(false);
                    }}
                >
                    <div role="dialog" aria-modal="true" aria-label="Profile settings" className="sn-modal">
                        <div className="sn-modal-body">
                            <Profile onClose={() => setIsProfileModalOpen(false)} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

SideNav.propTypes = {
    team: PropTypes.object,
    onSelectChannel: PropTypes.func,
    collapsed: PropTypes.bool,
    onToggleCollapse: PropTypes.func,
    onOpenAI: PropTypes.func,
    hasActiveChat: PropTypes.bool,
};