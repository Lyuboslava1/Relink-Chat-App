import { useContext, useEffect, useState } from "react";
import { AppContext } from "../../state/app.context";
import { MAX_CHANNEL_NAME_LENGTH, MIN_CHANNEL_NAME_LENGTH } from "../../common/constants";
import { addUserChannel } from "../../services/users.service";
import { createChannel, addUserToChannel } from "../../services/channels.service";
import { addChannelToTeam, getTeamMembersNames } from "../../services/teams.service";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './CreateChannel.css';

/**
 * CreateChannel component allows users to create a new channel within a team
 * and optionally add team members to it right away.
 *
 * @component
 * @param {Object} props.team - The selected team object.
 * @param {function} props.onClose - Closes the channel creation modal.
 * @param {function} props.onChannelCreated - Called after a channel is created successfully.
 */
export default function CreateChannel({ team, onClose, onChannelCreated }) {
    const [name, setName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [teamMembers, setTeamMembers] = useState([]);
    const [selected, setSelected] = useState([]);
    const { userData } = useContext(AppContext);


    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!team?.id) return;
            try {
                const members = await getTeamMembersNames(team.id);
                const names = Object.keys(members || {}).filter((u) => u !== userData?.username);
                if (!cancelled) setTeamMembers(names);
            } catch (error) {
                console.error("Failed to load team members:", error);
            }
        })();
        return () => { cancelled = true; };
    }, [team?.id, userData?.username]);

    
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (event.target.classList.contains('create-channel-overlay')) {
                onClose();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

    const toggleMember = (username) =>
        setSelected((prev) =>
            prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]
        );

    const handleCreateChannel = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!userData?.username) {
            toast.error("User profile is not loaded yet. Please wait.");
            return;
        }

        if (!team?.id) {
            toast.error("Invalid team selected.");
            return;
        }

        const trimmedName = name.trim();
        if (trimmedName.length < MIN_CHANNEL_NAME_LENGTH || trimmedName.length > MAX_CHANNEL_NAME_LENGTH) {
            toast.warn(`Channel name must be between ${MIN_CHANNEL_NAME_LENGTH} and ${MAX_CHANNEL_NAME_LENGTH} characters`);
            return;
        }

        setSubmitting(true);
        try {
            const channelId = await createChannel(trimmedName, userData.username, userData.username, team.id);
            await addUserChannel(channelId, userData.username);
            await addChannelToTeam(team.id, channelId);

            
            if (selected.length > 0) {
                const results = await Promise.allSettled(
                    selected.map((u) => addUserToChannel(channelId, u))
                );
                const failed = results.filter((r) => r.status === 'rejected').length;
                if (failed > 0) {
                    toast.warn(`${failed} member(s) could not be added to the channel.`);
                }
            }

            toast.success("Channel created successfully!");
            onClose();
            onChannelCreated();
        } catch (error) {
            console.error("Error creating channel:", error);
            toast.error(error.message || "Failed to create channel.");
            setSubmitting(false);
        }
    };

    const trimmedLength = name.trim().length;
    const tooShort = trimmedLength < MIN_CHANNEL_NAME_LENGTH;

    return (
        <div className="create-channel-overlay">
            <div className="create-channel-modal-box" role="dialog" aria-modal="true" aria-label="Create channel">
                <div className="create-channel-header">
                    <div>
                        <h4 className="create-channel-heading">Create a channel</h4>
                        {team?.name && <p className="create-channel-sub">in {team.name}</p>}
                    </div>
                    <button type="button" onClick={onClose} className="create-channel-close-btn" aria-label="Close">
                        &times;
                    </button>
                </div>
                <form onSubmit={handleCreateChannel}>
                    <div className="create-channel-body">
                        <label htmlFor="name" className="create-channel-label">Channel name</label>
                        <div className="create-channel-input-wrap">
                            <span className="create-channel-hash" aria-hidden="true">#</span>
                            <input
                                id="name"
                                name="name"
                                type="text"
                                required
                                autoFocus
                                autoComplete="off"
                                maxLength={MAX_CHANNEL_NAME_LENGTH}
                                placeholder="new-channel"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="create-channel-input"
                            />
                        </div>
                        <div className="create-channel-meta">
                            <span className={name && tooShort ? 'is-bad' : ''}>
                                {MIN_CHANNEL_NAME_LENGTH}&ndash;{MAX_CHANNEL_NAME_LENGTH} characters
                            </span>
                            <span>{trimmedLength}/{MAX_CHANNEL_NAME_LENGTH}</span>
                        </div>

                        
                        <div className="create-channel-members">
                            <div className="create-channel-members-title">
                                Add members {selected.length > 0 && `(${selected.length})`}
                            </div>
                            {teamMembers.length === 0 ? (
                                <p className="create-channel-members-empty">
                                    There are no other users in this team. Add people to the team first.
                                </p>
                            ) : (
                                <ul className="create-channel-members-list">
                                    {teamMembers.map((u) => (
                                        <li key={u}>
                                            <label className="create-channel-member-row">
                                                <input
                                                    type="checkbox"
                                                    checked={selected.includes(u)}
                                                    onChange={() => toggleMember(u)}
                                                />
                                                <span>{u}</span>
                                            </label>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                    <div className="create-channel-footer">
                        <button type="button" onClick={onClose} className="create-channel-cancel-btn">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || tooShort}
                            className="create-channel-submit-btn"
                        >
                            {submitting ? 'Creating...' : 'Create channel'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

CreateChannel.propTypes = {
    team: PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
    }),
    onClose: PropTypes.func.isRequired,
    onChannelCreated: PropTypes.func.isRequired,
};
