import { useContext, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { equalTo, get, onValue, orderByChild, query, ref } from 'firebase/database';
import { db } from '../../config/firebase-config';
import { AppContext } from '../../state/app.context';
import { getDirectChatPartner } from '../../services/channels.service';
import { getUserTimestamp } from '../../services/users.service';
import './ChatDock.css';

const AVATAR_COLORS = ['#5865f2', '#3ba55d', '#faa61a', '#eb459e', '#ed4245', '#9b59b6', '#1abc9c'];

const colorFor = (name = '') => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

 
function DockHead({ chat, username, onOpen, onClose, onReorder }) {
    const [unread, setUnread] = useState(0);
    const [photo, setPhoto] = useState(null);
    const [pulsing, setPulsing] = useState(false);
    const [isOver, setIsOver] = useState(false);
    const previousUnread = useRef(0);

    const isDirect = Boolean(chat.isDirect);
    const label = isDirect
        ? (getDirectChatPartner(chat.id, username) || chat.name || '')
        : (chat.name || '').toLowerCase();


    useEffect(() => {
        if (!chat?.id || !username) return undefined;

        let cancelled = false;
        const messagesQuery = query(ref(db, 'messages'), orderByChild('channelId'), equalTo(chat.id));

        const unsubscribe = onValue(messagesQuery, async (snapshot) => {
            const data = snapshot.val();
            if (!data) {
                if (!cancelled) setUnread(0);
                return;
            }
            try {
                const lastSeen = (await getUserTimestamp(chat.id, username)) || 0;
                const count = Object.values(data).filter(
                    (m) => m.senderUsername !== username && m.createdOn > lastSeen
                ).length;
                if (!cancelled) setUnread(count);
            } catch (error) {
                console.error(`Failed to count unread messages: ${error}`);
            }
        });

        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [chat?.id, username]);

    
    useEffect(() => {
        if (!isDirect || !label) {
            setPhoto(null);
            return undefined;
        }
        let cancelled = false;
        (async () => {
            try {
                const snapshot = await get(ref(db, `users/${label}/photoURL`));
                if (!cancelled) setPhoto(snapshot.val() || null);
            } catch {
                if (!cancelled) setPhoto(null);
            }
        })();
        return () => { cancelled = true; };
    }, [isDirect, label]);

    
    useEffect(() => {
        if (unread > previousUnread.current) {
            setPulsing(true);
            const timer = setTimeout(() => setPulsing(false), 1400);
            previousUnread.current = unread;
            return () => clearTimeout(timer);
        }
        previousUnread.current = unread;
        return undefined;
    }, [unread]);

    const unreadText = unread > 99 ? '99+' : String(unread);

    const handleDrop = (e) => {
        e.preventDefault();
        setIsOver(false);
        const fromId = e.dataTransfer.getData('text/plain');
        if (fromId && fromId !== chat.id) onReorder(fromId, chat.id);
    };

    return (
        <li
            className={`cd-head ${unread > 0 ? 'has-unread' : ''} ${pulsing ? 'is-pulsing' : ''} ${isOver ? 'is-over' : ''}`}
            draggable
            onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', chat.id);
                e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragEnter={() => setIsOver(true)}
            onDragLeave={() => setIsOver(false)}
            onDrop={handleDrop}
            onDragEnd={() => setIsOver(false)}
        >
            <button
                type="button"
                className="cd-open"
                onClick={() => onOpen(chat)}
                title={isDirect ? `Chat with ${label}` : `#${label}`}
                aria-label={`Open ${isDirect ? `chat with ${label}` : `#${label}`}${unread > 0 ? `, ${unread} unread` : ''}`}
            >
                <span
                    className="cd-avatar"
                    style={isDirect && !photo ? { background: colorFor(label) } : undefined}
                    aria-hidden="true"
                >
                    {isDirect
                        ? (photo
                            ? <img src={photo} alt="" />
                            : (label.charAt(0).toUpperCase() || '?'))
                        : '#'}
                </span>
                <span className="cd-name">{label}</span>
                {unread > 0 && <span className="cd-badge">{unreadText}</span>}
            </button>
            <button
                type="button"
                className="cd-close"
                onClick={() => onClose(chat.id)}
                aria-label={`Close ${label}`}
                title="Close chat"
            >
                &times;
            </button>
        </li>
    );
}

DockHead.propTypes = {
    chat: PropTypes.object.isRequired,
    username: PropTypes.string,
    onOpen: PropTypes.func.isRequired,
    onClose: PropTypes.func.isRequired,
    onReorder: PropTypes.func.isRequired,
};


export default function ChatDock({ chats, onOpen, onClose, onReorder = () => {} }) {
    const { userData } = useContext(AppContext);

    if (!chats || chats.length === 0) return null;

    return (
        <nav className="chat-dock" aria-label="Minimized chats">
            <ul className="cd-list">
                {chats.map((chat) => (
                    <DockHead
                        key={chat.id}
                        chat={chat}
                        username={userData?.username}
                        onOpen={onOpen}
                        onClose={onClose}
                        onReorder={onReorder}
                    />
                ))}
            </ul>
        </nav>
    );
}

ChatDock.propTypes = {
    chats: PropTypes.arrayOf(PropTypes.object),
    onOpen: PropTypes.func.isRequired,
    onClose: PropTypes.func.isRequired,
    onReorder: PropTypes.func,
};
