import { useContext, useEffect, useMemo, useState } from "react";
import { AppContext } from "../../state/app.context";
import { useLocation } from "react-router-dom";
import { equalTo, onValue, orderByChild, query as dbQuery, ref } from "firebase/database";
import { db } from "../../config/firebase-config";
import CreateChannel from "../../views/CreateChannel/CreateChannel";
import { addUserToChannel, getChannelByName, getUserChannels, getLeftChannels, deleteChannelById } from "../../services/channels.service";
import { getTeamMembersNames } from "../../services/teams.service";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../Channels/Channels.css';


const readSavedChannelId = () => {
    try {
        return JSON.parse(sessionStorage.getItem('selectedChat'))?.id || '';
    } catch {
        return '';
    }
};


const toTimestamp = (value) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric;
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
};

/**
 * List of text channels for a team.
 *
 * - Every public channel of the team is listed; opening one joins it automatically.
 * - Private channels are listed only for members who were added to them.
 * - Channels the user left (or was removed from) are hidden until they are added back.
 * - The search box filters the list while you type (Esc clears it).
 * - Alt+ArrowUp / Alt+ArrowDown moves to the previous / next channel.
 *
 * @component
 * @param {Object} props.team - The current team object.
 * @param {Function} props.onSelectChannel - Called with the channel the user opens.
 */
export default function Channels({ team, onSelectChannel }) {
    const location = useLocation();
    const { userData } = useContext(AppContext);
    const [currentTeam, setCurrentTeam] = useState(team || location.state?.team);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [channels, setChannels] = useState([]);
    const [loading, setLoading] = useState(true);
    const [channelUpdated, setChannelUpdated] = useState(false);
    const [search, setSearch] = useState('');
    const [collapsed, setCollapsed] = useState(false);
    const [activeChannelId, setActiveChannelId] = useState(readSavedChannelId);
    const [unreadByChannel, setUnreadByChannel] = useState({});

    
    useEffect(() => {
        if (!team) {
            const savedTeam = localStorage.getItem("selectedTeam");
            if (savedTeam) {
                try {
                    setCurrentTeam(JSON.parse(savedTeam));
                } catch (error) {
                    console.error(`Failed to parse team from localStorage: ${error}`);
                }
            }
        } else {
            setCurrentTeam(team);
        }
    }, [location.state, team]);

    
    useEffect(() => {
        let isMounted = true;

        const loadChannels = async () => {
            if (!userData?.username || !currentTeam?.id) return;
            try {
                const [joinedIds, teamChannels, leftIds] = await Promise.all([
                    getUserChannels(userData.username).catch(() => []),
                    getChannelByName('', currentTeam.id),
                    getLeftChannels(userData.username).catch(() => []),
                ]);
                const joined = new Set(joinedIds);
                const left = new Set(leftIds);

                const visible = teamChannels
                    .filter((ch) => ch?.id && !(left.has(ch.id) && !joined.has(ch.id)))
                    .filter((ch) => !ch.isPrivate || joined.has(ch.id))
                    .map((ch) => ({ ...ch, joined: joined.has(ch.id) }))
                    .sort((a, b) => (Date.parse(a.createdOn) || 0) - (Date.parse(b.createdOn) || 0));

                if (isMounted) {
                    setChannels(visible);
                    setLoading(false);
                }
            } catch (e) {
                if (isMounted) {
                    setLoading(false);
                    toast.error(`Error loading channels: ${e}`);
                }
            }
        };

        loadChannels();
        return () => { isMounted = false; };
    }, [userData, currentTeam, channelUpdated]);

   
    useEffect(() => {
        const username = userData?.username;
        const joinedChannels = channels.filter((channel) => channel.joined);

        if (!username || joinedChannels.length === 0) {
            setUnreadByChannel({});
            return undefined;
        }

        const unsubscribes = [];

        joinedChannels.forEach((channel) => {
            let messages = [];
            let lastRead = 0;
            let messagesReady = false;
            let readReady = false;

            const recompute = () => {
                if (!messagesReady || !readReady) return;

                
                if (channel.id === activeChannelId) {
                    setUnreadByChannel((previous) => (
                        previous[channel.id] === 0
                            ? previous
                            : { ...previous, [channel.id]: 0 }
                    ));
                    return;
                }

                const count = messages.filter((message) =>
                    message?.senderUsername !== username &&
                    toTimestamp(message?.createdOn) > lastRead
                ).length;

                setUnreadByChannel((previous) => (
                    previous[channel.id] === count
                        ? previous
                        : { ...previous, [channel.id]: count }
                ));
            };

            unsubscribes.push(
                onValue(
                    dbQuery(
                        ref(db, "messages"),
                        orderByChild("channelId"),
                        equalTo(channel.id)
                    ),
                    (snapshot) => {
                        messages = Object.values(snapshot.val() || {});
                        messagesReady = true;
                        recompute();
                    },
                    (error) => console.error(`Unread messages listener failed for ${channel.id}:`, error)
                )
            );

            unsubscribes.push(
                onValue(
                    ref(db, `channels/${channel.id}/members/${username}`),
                    (snapshot) => {
                        lastRead = toTimestamp(snapshot.val());
                        readReady = true;
                        recompute();
                    },
                    (error) => console.error(`Read timestamp listener failed for ${channel.id}:`, error)
                )
            );
        });

        return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    }, [channels, userData?.username, activeChannelId]);

   
    useEffect(() => {
        const handleChannelsChanged = (event) => {
            const leftId = event.detail?.leftId;
            if (leftId) {
                setChannels((prev) => prev.filter((ch) => ch.id !== leftId));
                setActiveChannelId((current) => (current === leftId ? '' : current));
            }
            setChannelUpdated((prev) => !prev);
        };

        window.addEventListener('channels-changed', handleChannelsChanged);
        return () => window.removeEventListener('channels-changed', handleChannelsChanged);
    }, []);

    
    useEffect(() => {
        const handleKeyDown = (event) => {
            if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
            if (channels.length === 0) return;

            event.preventDefault();
            const currentIndex = channels.findIndex((ch) => ch.id === activeChannelId);
            const step = event.key === 'ArrowDown' ? 1 : -1;
            const nextIndex = currentIndex === -1
                ? (step === 1 ? 0 : channels.length - 1)
                : (currentIndex + step + channels.length) % channels.length;

            handleChannelClick(channels[nextIndex]);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [channels, activeChannelId, userData, onSelectChannel]);

    const handleChannelCreated = () => setChannelUpdated((prev) => !prev);

    
    const handleCreateClick = async () => {
        if (!currentTeam?.id) return;

        try {
            const members = await getTeamMembersNames(currentTeam.id);

            if (Object.keys(members).length < 2) {
                toast.info('Invite at least one person to the team before creating a channel.');
                return;
            }

            setIsPopupOpen(true);
        } catch (error) {
            toast.error(`Could not check team members: ${error.message || error}`);
        }
    };

   
    const handleChannelClick = async (channel) => {
        try {
            let selected = channel;

            if (!channel.joined) {
                await addUserToChannel(channel.id, userData.username);
                selected = { ...channel, joined: true };
            }

            sessionStorage.setItem('selectedChat', JSON.stringify(selected));
            setActiveChannelId(selected.id);
            setChannels((prev) =>
                prev.map((ch) =>
                    ch.id === selected.id ? { ...ch, joined: true, hasNewMessages: false } : ch
                )
            );

            onSelectChannel(selected);
        } catch (error) {
            toast.error(`Failed to open channel: ${error}`);
        }
    };

    const isOwner = userData?.username === currentTeam?.owner;

    
    const canDeleteChannel = (channel) =>
        isOwner || (Boolean(userData?.username) && channel.owner === userData.username);

    
    const handleDeleteChannel = async (channel) => {
        if (!canDeleteChannel(channel)) return;
        if (!window.confirm(`Delete #${channel.name.toLowerCase()}? This cannot be undone.`)) return;

        try {
            await deleteChannelById(channel.id, currentTeam.id);

            window.dispatchEvent(new CustomEvent('channels-changed', { detail: { leftId: channel.id } }));

            if (activeChannelId === channel.id) {
                sessionStorage.removeItem('selectedChat');
                setActiveChannelId('');
                onSelectChannel(null);
            }

            setChannels((prev) => prev.filter((ch) => ch.id !== channel.id));
            setChannelUpdated((prev) => !prev);
            toast.success(`#${channel.name.toLowerCase()} was deleted.`);
        } catch (error) {
            toast.error(`Failed to delete channel: ${error}`);
        }
    };
    const query = search.trim().toLowerCase();

    const filtered = useMemo(
        () => (query ? channels.filter((ch) => ch.name.toLowerCase().includes(query)) : channels),
        [channels, query]
    );

    const visibleChannels = collapsed && !query
        ? filtered.filter((ch) => ch.id === activeChannelId)
        : filtered;

    const showEmptyTeam = !loading && channels.length === 0;
    const showNoMatch = !loading && channels.length > 0 && filtered.length === 0;

    return (
        <div className="ch-root">
            <div className="ch-search-wrap">
                <svg className="ch-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                    type="text"
                    placeholder="Find a channel"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
                    aria-label="Find a channel"
                    autoComplete="off"
                    className="ch-search"
                />
                {search && (
                    <button type="button" onClick={() => setSearch('')} className="ch-search-clear" aria-label="Clear search">
                        &times;
                    </button>
                )}
            </div>

            <div className="ch-header">
                <button
                    type="button"
                    onClick={() => setCollapsed((v) => !v)}
                    aria-expanded={!collapsed}
                    className="ch-category"
                >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
                        className={`ch-chevron ${collapsed ? 'is-collapsed' : ''}`}>
                        <path d="M5.3 9.3a1 1 0 0 1 1.4 0l5.3 5.29 5.3-5.3a1 1 0 1 1 1.4 1.42l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.41Z" />
                    </svg>
                    <span>Text channels</span>
                    {channels.length > 0 && <span className="ch-count">{channels.length}</span>}
                </button>
                <button
                    type="button"
                    onClick={handleCreateClick}
                    aria-label="Create channel"
                    title="Create channel"
                    className="ch-add"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                        <path d="M12 5v14M5 12h14" />
                    </svg>
                </button>
            </div>

            <ul className="ch-list">
                {loading && <li className="ch-state">Loading channels...</li>}

                {visibleChannels.map((ch) => {
                    const active = activeChannelId === ch.id;
                    const unreadCount = unreadByChannel[ch.id] || 0;
                    return (
                        <li key={ch.id}>
                            <div className={`ch-item ${active ? 'is-active' : ''} ${ch.joined ? '' : 'is-unjoined'} ${unreadCount > 0 ? 'has-new' : ''}`}>
                                <button
                                    type="button"
                                    onClick={() => handleChannelClick(ch)}
                                    aria-current={active ? 'page' : undefined}
                                    className="ch-item-btn"
                                    title={ch.joined ? undefined : 'Open to join this channel'}
                                >
                                    {ch.isPrivate ? (
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-label="Private channel" className="ch-lock">
                                            <path d="M17 11V7a5 5 0 0 0-10 0v4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2Zm-8-4a3 3 0 0 1 6 0v4H9V7Z" />
                                        </svg>
                                    ) : (
                                        <span className="ch-hash" aria-hidden="true">#</span>
                                    )}
                                    <span className="ch-name">{ch.name.toLowerCase()}</span>
                                    {unreadCount > 0 && (
                                        <span
                                            className="ch-unread-badge"
                                            aria-label={`${unreadCount} unread messages`}
                                        >
                                            {unreadCount > 99 ? "99+" : unreadCount}
                                        </span>
                                    )}
                                </button>
                                {canDeleteChannel(ch) && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteChannel(ch)}
                                        className="ch-delete"
                                        aria-label={`Delete #${ch.name.toLowerCase()}`}
                                        title="Delete channel"
                                    >
                                        &times;
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}

                {showNoMatch && <li className="ch-state">No channel matches &ldquo;{search.trim()}&rdquo;</li>}

                {showEmptyTeam && (
                    <li className="ch-empty">
                        <p className="ch-empty-title">No channels yet</p>
                        <p className="ch-empty-text">Use the + button above to create the first channel for this team.</p>
                    </li>
                )}
            </ul>

            {isPopupOpen && (
                <CreateChannel
                    team={currentTeam}
                    onClose={() => setIsPopupOpen(false)}
                    onChannelCreated={handleChannelCreated}
                />
            )}
        </div>
    );
}

Channels.propTypes = {
    team: PropTypes.shape({
        name: PropTypes.string.isRequired,
        owner: PropTypes.string,
        createdOn: PropTypes.string,
        id: PropTypes.string,
        members: PropTypes.oneOfType([
            PropTypes.arrayOf(PropTypes.string),
            PropTypes.object,
        ]),
    }),
    onSelectChannel: PropTypes.func.isRequired,
};