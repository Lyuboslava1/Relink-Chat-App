import { useState, useEffect, useRef, useContext, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import PropTypes from 'prop-types';
import { equalTo, onValue, orderByChild, query as dbQuery, ref } from "firebase/database";
import { db } from "../../config/firebase-config";
import { searchUsers, getUserByUsername, findTeamMembers, searchUsersByEmail } from "../../services/users.service";
import { startDirectChat, getUserDirectChats, deleteDirectChat, getDirectChatId } from "../../services/channels.service";
import { AppContext } from "../../state/app.context";
import { defaultPhotoUrl } from "../../common/constants";
import UserProfileModal from "../UserProfileModal/UserProfileModal";
import './SearchUser.css';
import PresenceDot from "../PresenceDot/PresenceDot";
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const PLACEHOLDERS = {
    username: "Find a user...",
    email: "Find by email...",
    team: "Find users by team...",
};

const MAX_RESULTS = {
    username: 20,
    email: 4,
    team: 20,
};

const toResult = (user) => {
    if (!user || typeof user !== 'object') return null;
    return {
        username: user.username,
        email: user.email,
        photoURL: user.photoURL || defaultPhotoUrl,
    };
};

/**
 * People search and the list of direct chats.
 *
 * mode:
 *  - "all"    (default) both parts together
 *  - "search" only the search box and its results
 *  - "direct" only the list of direct chats
 *
 * onUnreadChange: called with the total number of unread direct messages.
 */
const SearchUser = ({ onOpenChat, mode = 'all', onUnreadChange }) => {
    const showSearch = mode !== 'direct';
    const showDirect = mode !== 'search';

    const [searchType, setSearchType] = useState("username");
    const [query, setQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [directChats, setDirectChats] = useState([]);
    const [unread, setUnread] = useState({});
    const containerRef = useRef(null);
    const inputRef = useRef(null);
    const { userData } = useContext(AppContext);
    const navigate = useNavigate();
    const username = userData?.username;
    const [profileUsername, setProfileUsername] = useState(null);

    const loadDirectChats = useCallback(async () => {
        if (!username) return;
        try {
            const rawChats = await getUserDirectChats(username);

            const chatUsernames = Array.isArray(rawChats)
                ? rawChats
                : (rawChats ? Object.values(rawChats) : []);

            const chatUsersDetails = await Promise.all(
                chatUsernames.map(async (item) => {
                    const name = typeof item === 'string' ? item : (item?.username || item?.name);
                    if (!name) return null;
                    try {
                        const userObj = await getUserByUsername(name);
                        return {
                            username: name,
                            photoURL: userObj?.photoURL || defaultPhotoUrl
                        };
                    } catch {
                        return { username: name, photoURL: defaultPhotoUrl };
                    }
                })
            );

            setDirectChats(chatUsersDetails.filter(Boolean));
        } catch (error) {
            console.error("Failed to load direct chats:", error);
        }
    }, [username]);

    
    useEffect(() => {
        if (!showDirect) return undefined;
        loadDirectChats();
        window.addEventListener('direct-chats-changed', loadDirectChats);
        return () => window.removeEventListener('direct-chats-changed', loadDirectChats);
    }, [loadDirectChats, showDirect]);

    

    const chatNamesKey = directChats.map((c) => c.username).join('|');

    useEffect(() => {
        if (!showDirect || !username || !chatNamesKey) {
            setUnread({});
            return undefined;
        }

        const unsubscribes = [];

        chatNamesKey.split('|').forEach((name) => {
            const chatId = getDirectChatId(username, name);
            let messages = [];
            let lastRead = 0;
            let messagesReady = false;
            let readReady = false;

            const recompute = () => {
                if (!messagesReady || !readReady) return;
                const count = messages.filter(
                    (m) => m.senderUsername !== username && m.createdOn > lastRead
                ).length;
                setUnread((prev) => (prev[name] === count ? prev : { ...prev, [name]: count }));
            };

            unsubscribes.push(
                onValue(
                    dbQuery(ref(db, 'messages'), orderByChild('channelId'), equalTo(chatId)),
                    (snapshot) => {
                        messages = Object.values(snapshot.val() || {});
                        messagesReady = true;
                        recompute();
                    },
                    (error) => console.error("Unread listener failed:", error)
                )
            );

            unsubscribes.push(
                onValue(
                    ref(db, `channels/${chatId}/members/${username}`),
                    (snapshot) => {
                        const value = snapshot.val();
                        lastRead = typeof value === 'number' ? value : 0;
                        readReady = true;
                        recompute();
                    },
                    (error) => console.error("Read-time listener failed:", error)
                )
            );
        });

        return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    }, [chatNamesKey, username, showDirect]);

    
    useEffect(() => {
        if (!onUnreadChange) return;
        const total = directChats.reduce((sum, c) => sum + (unread[c.username] || 0), 0);
        onUnreadChange(total);
    }, [unread, directChats, onUnreadChange]);

    useEffect(() => {
        if (!showSearch) return undefined;
        const term = query.trim().toLowerCase();

        if (!term) {
            setSearchResults([]);
            setIsDropdownOpen(false);
            return undefined;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                let results = [];

                if (searchType === "username") {
                    const users = await searchUsers(term);
                    if (Array.isArray(users)) {
                        results = users.map(toResult);
                    }
                } else if (searchType === "email") {
                    const users = await searchUsersByEmail(term);
                    results = users.map(toResult);
                } else if (searchType === "team") {
                    const names = await findTeamMembers(term, username);
                    if (Array.isArray(names)) {
                        const users = await Promise.all(names.slice(0, 20).map(getUserByUsername));
                        results = users.filter(Boolean).map(toResult);
                    }
                }

                results = results
                    .filter(Boolean)
                    .filter((user) => user.username && user.username !== username)
                    .filter((user) => {
                        const uname = user.username.toLowerCase();
                        if (uname === 'иво тест' || uname.includes('ivo test')) return false;
                        return true;
                    })
                    .slice(0, MAX_RESULTS[searchType]);

                if (!cancelled) {
                    setSearchResults(results);
                    setIsDropdownOpen(true);
                }
            } catch (error) {
                console.error("Search error:", error);
                if (!cancelled) {
                    toast.error(`Search failed: ${error.message || error}`);
                    setSearchResults([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, searchType, username, showSearch]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleDM = async (targetUser) => {
        setIsDropdownOpen(false);

        if (!username) {
            toast.error("You must be logged in to chat.");
            return;
        }

        if (targetUser.username === username) {
            toast.info("You cannot start a chat with yourself.");
            return;
        }

        try {
            const chat = await startDirectChat(username, targetUser.username);
            setQuery('');
            window.dispatchEvent(new CustomEvent('direct-chats-changed', { detail: {} }));

            if (onOpenChat) {
                onOpenChat(chat);
            } else {
                sessionStorage.setItem('selectedChat', JSON.stringify(chat));
                navigate('/home');
            }
        } catch (error) {
            console.error("Failed to start chat:", error);
            toast.error(`Could not start the chat: ${error.message || error}`);
        }
    };

   
    const handleDeleteDM = async (name) => {
        if (!window.confirm(`Remove your chat with ${name}? It will disappear from your list. The messages are kept and ${name} is not affected.`)) return;
        try {
            const id = await deleteDirectChat(username, name);
            window.dispatchEvent(new CustomEvent('direct-chats-changed', { detail: { deletedId: id } }));
            toast.success("Chat removed from your list.");
        } catch (error) {
            console.error("Failed to remove chat:", error);
            toast.error(`Could not remove the chat: ${error.message || error}`);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (searchResults[0]) handleDM(searchResults[0]);
    };

    return (
        <div className="search-user-container" ref={containerRef}>
            {showSearch && (
                <>
                    <form onSubmit={handleSubmit} className="search-form">
                        <select
                            value={searchType}
                            onChange={(e) => setSearchType(e.target.value)}
                            className="search-select"
                            aria-label="Search by"
                        >
                            <option value="username">User</option>
                            <option value="email">Email</option>
                            <option value="team">Team</option>
                        </select>
                        <div className="search-input-wrapper">
                            <svg className="search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z" />
                            </svg>
                            <input
                                ref={inputRef}
                                type="text"
                                name="query"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onFocus={() => query.trim() && setIsDropdownOpen(true)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                        setQuery('');
                                        setIsDropdownOpen(false);
                                    }
                                }}
                                placeholder={PLACEHOLDERS[searchType]}
                                aria-label="Find a user"
                                className="search-input"
                                autoComplete="off"
                            />
                        </div>
                    </form>

                    {isDropdownOpen && (
                        <div className="search-dropdown">
                            {searchResults.length > 0 ? (
                                <div className="search-results-list">
                                    {searchResults.map((user) => (
                                        <button
                                            key={user.username}
                                            type="button"
                                            className="search-result-item"
                                            onClick={() => handleDM(user)}
                                            title={`Message ${user.username}`}
                                        >
                                            <span className="search-user-info">
                                                <img
                                                    src={user.photoURL}
                                                    alt=""
                                                    className="search-user-avatar"
                                                />
                                                <span className="search-username">
                                                    {searchType === 'email' && user.email ? user.email : user.username}
                                                </span>
                                            </span>
                                            <span className="search-chat-btn">Message</span>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <div className="search-empty">{loading ? 'Searching...' : 'No users found'}</div>
                            )}
                        </div>
                    )}
                </>
            )}

            {showDirect && (mode === 'direct' || directChats.length > 0) && (
                <div className="search-dm-section">
                    {mode !== 'direct' && <div className="search-dm-heading">Direct messages</div>}
                    {directChats.length === 0 ? (
                        <p className="search-dm-empty">
                            No direct messages yet. Search for a user above to start a chat.
                        </p>
                    ) : (
                    <ul className="search-dm-list">
                        {directChats.map(({ username: name, photoURL }) => {
                            const count = unread[name] || 0;
                            return (
                                <li key={name} className="search-dm-row">
                                    <button
                                        type="button"
                                        className="search-dm-avatar-btn"
                                        onClick={() => setProfileUsername(name)}
                                        aria-label={`Профил на ${name}`}
                                        title="Виж профила"
                                    >
                                        <span className="search-avatar-wrap">
                                            <img
                                                src={photoURL}
                                                alt=""
                                                className="search-user-avatar"
                                                style={{
                                                    width: '28px',
                                                    height: '28px',
                                                    borderRadius: '50%',
                                                    objectFit: 'cover'
                                                }}
                                            />
                                            <PresenceDot username={name} />
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className={`search-dm-item ${count > 0 ? 'has-unread' : ''}`}
                                        onClick={() => handleDM({ username: name })}
                                        aria-label={count > 0 ? `${name}, ${count} unread` : name}
                                    >
                                        <span className="search-dm-name">{name}</span>
                                        {count > 0 && (
                                            <span className="search-dm-badge">
                                                {count > 99 ? '99+' : count}
                                            </span>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        className="search-dm-delete"
                                        onClick={() => handleDeleteDM(name)}
                                        aria-label={`Remove chat with ${name}`}
                                        title="Remove chat"
                                    >
                                        &times;
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    )}
                </div>
            )}

            {showDirect && profileUsername && (
                <UserProfileModal
                    username={profileUsername}
                    onClose={() => setProfileUsername(null)}
                />
            )}
        </div>
    );
};

SearchUser.propTypes = {
    onOpenChat: PropTypes.func,
    mode: PropTypes.oneOf(['all', 'search', 'direct']),
    onUnreadChange: PropTypes.func,
};

export default SearchUser;