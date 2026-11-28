import { useContext, useEffect, useState } from "react";
import { AppContext } from "../../state/app.context";
import { MAX_CHANNEL_NAME_LENGTH, MIN_CHANNEL_NAME_LENGTH } from "../../common/constants";
import { addUserChannel } from "../../services/users.service";
import { createChannel } from "../../services/channels.service";
import { addChannelToTeam } from "../../services/teams.service";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './CreateChannel.css';

/**
 * CreateChannel component allows users to create a new channel within a team.
 *
 * @component
 * @param {Object} props.team - The selected team object.
 * @param {function} props.onClose - Closes the channel creation modal.
 * @param {function} props.onChannelCreated - Called after a channel is created successfully.
 */
export default function CreateChannel({ team, onClose, onChannelCreated }) {
    const [name, setName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const { userData } = useContext(AppContext);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (event.target.classList.contains('create-channel-overlay')) {
                onClose();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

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
    }),
    onClose: PropTypes.func.isRequired,
    onChannelCreated: PropTypes.func.isRequired,
};
