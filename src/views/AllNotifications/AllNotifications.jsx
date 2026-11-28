import { useContext, useEffect, useState } from 'react';
import { AppContext } from "../../state/app.context";
import { acceptInvitation, getInvitations, rejectInvitation } from "../../services/invitations.service";
import { addUserTeam } from '../../services/users.service';
import { addTeamMember } from '../../services/teams.service';
import SideNav from '../../components/SideNav/SideNav';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './AllNotifications.css';


export default function AllNotifications() {
    const { userData } = useContext(AppContext);
    const [notifications, setNotifications] = useState([]);
    const [acceptedInvitations, setAcceptedInvitations] = useState([]);
    const [rejectedInvitations, setRejectedInvitations] = useState([]);

    useEffect(() => {
        const loadNotifications = async () => {
            try {
                if (!userData || !userData.email) {
                    return;
                }

                const allNotifications = await getInvitations(userData.email);
                const pendingNotifications = allNotifications.filter(n => n.status === 'pending');
                const accepted = allNotifications.filter(n => n.status === 'accepted');
                const rejected = allNotifications.filter(n => n.status === 'rejected');

                setNotifications(pendingNotifications);
                setAcceptedInvitations(accepted);
                setRejectedInvitations(rejected);

            } catch (error) {
                toast.error(`Failed to fetch Notifications: ${error.message || error}`);
            }
        };

        loadNotifications();
    }, [userData]);

    const handleAccept = async (id) => {
        try {
            const targetNotification = notifications.find(n => n.id === id);
            const teamId = await acceptInvitation(id, userData.username);

            await addUserTeam(teamId, userData.username);
            await addTeamMember(teamId, userData.username);

            setNotifications(prev => prev.filter(n => n.id !== id));

            if (targetNotification) {
                const updatedNotification = {
                    ...targetNotification,
                    status: 'accepted',
                    updatedOn: new Date().toDateString()
                };
                setAcceptedInvitations(prev => [...prev, updatedNotification]);
            }

            toast.success('Invitation accepted');
        } catch (error) {
            toast.error(`Failed to accept invitation: ${error.message || error}`);
        }
    };

    const handleReject = async (id) => {
        try {
            const targetNotification = notifications.find(n => n.id === id);
            await rejectInvitation(id, userData.username);

            setNotifications(prev => prev.filter(n => n.id !== id));

            if (targetNotification) {
                const updatedNotification = {
                    ...targetNotification,
                    status: 'rejected',
                    updatedOn: new Date().toDateString()
                };
                setRejectedInvitations(prev => [...prev, updatedNotification]);
            }

            toast.warn('Invitation rejected');
        } catch (error) {
            toast.error(`Failed to reject invitation: ${error.message || error}`);
        }
    };

    return (
        <div className="home notifications-layout-wrapper">
            <div className="home-channels">
                <SideNav onOpenAI={() => {}} hasActiveChat={false} />
            </div>
            <div className="notifications-content-area">
                <div className="notifications-main-container">
                </div>

                <div className="notifications-section">
                    <h3 className="notifications-section-title">Pending Invitations</h3>
                    {notifications.length > 0 ? (
                        <ul className="notifications-list">
                            {notifications.map((n) => (
                                <li key={n.id} className="notification-card">
                                    <div className="notification-info">
                                        <p className="notification-message">
                                            {n.message}
                                        </p>
                                        <p className="notification-meta">
                                            from <span className="highlight-user">{n.senderUsername}</span> on{" "}
                                            {n.createdOn ? new Date(n.createdOn).toDateString() : 'Unknown date'}
                                        </p>
                                    </div>
                                    <div className="notification-actions">
                                        <button
                                            type="button"
                                            className="notification-btn accept-btn"
                                            onClick={() => handleAccept(n.id)}
                                        >
                                            Accept
                                        </button>
                                        <button
                                            type="button"
                                            className="notification-btn reject-btn"
                                            onClick={() => handleReject(n.id)}
                                        >
                                            Reject
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="notifications-empty">No pending invitations</p>
                    )}
                </div>

                
                <div className="notifications-columns-row">
                    <div className="notifications-column">
                        <h3 className="notifications-section-title">Accepted Invitations</h3>
                        {acceptedInvitations.length > 0 ? (
                            <ul className="notifications-list">
                                {acceptedInvitations.map((n) => (
                                    <li key={n.id} className="notification-card accepted-card">
                                        <div className="notification-info">
                                            <p className="notification-message">
                                                Invitation for {n.type || 'team'} <span className="team-highlight">{n.teamName || ''}</span>
                                            </p>
                                            <p className="notification-meta">
                                                from <span className="highlight-user">{n.senderUsername}</span> on {n.updatedOn || 'Recently'}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="notifications-empty">No accepted invitations</p>
                        )}
                    </div>

                    <div className="notifications-column">
                        <h3 className="notifications-section-title">Rejected Invitations</h3>
                        {rejectedInvitations.length > 0 ? (
                            <ul className="notifications-list">
                                {rejectedInvitations.map((n) => (
                                    <li key={n.id} className="notification-card rejected-card">
                                        <div className="notification-info">
                                            <p className="notification-message">
                                                Invitation for {n.type || 'team'} <span className="team-highlight">{n.teamName || ''}</span>
                                            </p>
                                            <p className="notification-meta">
                                                from <span className="highlight-user">{n.senderUsername}</span> on {n.updatedOn || 'Recently'}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="notifications-empty">No rejected invitations</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}