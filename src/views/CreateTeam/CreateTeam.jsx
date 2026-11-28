import { useContext, useEffect, useState } from "react";
import { AppContext } from "../../state/app.context";
import { createTeam, getTeamByName, addTeamMember } from "../../services/teams.service";
import UserPicker from '../../components/UserPicker/UserPicker';
import { MAX_TEAM_NAME_LENGTH, MIN_TEAM_NAME_LENGTH } from "../../common/constants";
import { addUserTeam } from "../../services/users.service";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './CreateTeam.css';

export default function CreateTeam({ onClose, onTeamCreated }) {
    const [teamName, setTeamName] = useState('');
    const [invited, setInvited] = useState([]);
    const [loading, setLoading] = useState(false);
    const { user, userData } = useContext(AppContext);

    const identifier = userData?.username || userData?.uid || user?.uid;
    const isUserLoaded = Boolean(identifier);

    const others = invited.filter(({ username }) => username !== identifier);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                event.target.classList.contains('modal-overlay') ||
                event.target.classList.contains('create-team-overlay')
            ) {
                onClose();
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const handleCreateTeam = async (e) => {
        e.preventDefault();

        if (loading) return; 

        if (!isUserLoaded) {
            toast.error("User profile is not loaded yet. Please wait.");
            return;
        }

        const trimmedName = teamName.trim();

        if (trimmedName.length < MIN_TEAM_NAME_LENGTH || trimmedName.length > MAX_TEAM_NAME_LENGTH) {
            toast.error(`Team name must be between ${MIN_TEAM_NAME_LENGTH} and ${MAX_TEAM_NAME_LENGTH} characters.`);
            return;
        }

        if (others.length === 0) {
            toast.error("Add at least one other member to create a team.");
            return;
        }

        try {
            setLoading(true);

            const alreadyExists = await getTeamByName(trimmedName);

            if (alreadyExists) {
                toast.error(`Team "${trimmedName}" already exists.`);
                return; 
            }

            const newTeam = {
                name: trimmedName,
                owner: identifier,
                createdOn: new Date().toString(),
            };

            const teamId = await createTeam(newTeam, identifier);

            if (!teamId) {
                throw new Error("Team was not created: no ID was returned.");
            }

            newTeam.id = teamId;

            await addUserTeam(teamId, identifier);

            await Promise.all(
                others.map(async ({ username }) => {
                    await addTeamMember(teamId, username);
                    await addUserTeam(teamId, username);
                })
            );

            setTeamName('');
            setInvited([]);
            onClose();
            if (onTeamCreated) {
                onTeamCreated(newTeam);
            }
            toast.success("Team created successfully!");
        } catch (error) {
            console.error("Error creating team:", error);
            toast.error(error.message || "Failed to create team.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="modal-overlay create-team-overlay">
            <div className="modal-box create-team-modal-box">
                <div className="modal-header">
                    <h2 className="modal-title">Create a Team</h2>
                    <p className="modal-subtitle">Your team is where you and your friends hang out. Make yours and start talking.</p>
                    <button
                        type="button"
                        onClick={onClose}
                        className="modal-close-btn"
                        aria-label="Close"
                    >
                        &times;
                    </button>
                </div>

                <form onSubmit={handleCreateTeam} className="modal-form">
                    <div className="modal-field">
                        <label htmlFor="teamName" className="modal-label">Team Name</label>
                        <input
                            id="teamName"
                            name="name"
                            type="text"
                            required
                            autoComplete="off"
                            placeholder="e.g. Awesome Coders"
                            value={teamName}
                            onChange={(e) => setTeamName(e.target.value)}
                            className="modal-input"
                            autoFocus
                            disabled={loading}
                        />
                    </div>

                    <div className="modal-field">
                        <label className="modal-label">Add members</label>
                        <UserPicker selected={invited} onChange={setInvited} />
                        {others.length === 0 && (
        <p className="modal-hint">A team needs at least one other member.</p>
    )}
                    </div>

                    <div className="modal-footer">
                        <button
                            type="button"
                            onClick={onClose}
                            className="modal-cancel-btn"
                            disabled={loading}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="modal-submit-btn"
                            disabled={loading || !isUserLoaded || others.length === 0}
                        >
                            {!isUserLoaded ? "Loading user..." : loading ? "Creating..." : "Create"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

CreateTeam.propTypes = {
    onClose: PropTypes.func.isRequired,
    onTeamCreated: PropTypes.func,
};