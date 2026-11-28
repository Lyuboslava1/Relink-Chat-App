import { useContext, useEffect } from "react";
import { onValue } from 'firebase/database';
import { AppContext } from '../../state/app.context';
import { useNavigate } from 'react-router-dom';
import { invitationsQuery } from '../../services/invitations.service.js';
import 'react-toastify/dist/ReactToastify.css';
import './Invitations.css';


export default function Invitations() {
    const { userData, setInvitations } = useContext(AppContext);
    const navigate = useNavigate();

    useEffect(() => {
        if (!userData || !userData.email) {
            return;
        }

        const unsubscribe = onValue(invitationsQuery(userData.email), (snapshot) => {
            const data = snapshot.val();
            const invitesList = data ? Object.values(data) : [];
            const filteredInvites = invitesList.filter(invite => invite.status === 'pending');
            setInvitations(filteredInvites);
        }, {
            onlyOnce: false,
        });

        return () => unsubscribe();
    }, [userData, setInvitations]);

    const handleNotifications = () => {
        navigate('/notifications');
    };

    return (
        <div className="invitations-wrapper">
            <button
                type="button"
                onClick={handleNotifications}
                className="invitations-btn"
            >
                <h2 className="invitations-title">Notifications</h2>
            </button>
        </div>
    );
}


Invitations.propTypes = {};