import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import EmptyChatState from '../EmptyChatState/EmptyChatState.jsx';
import Chat from '../../components/Chat/Chat';
import ChatDock from '../../components/ChatDock/ChatDock';
import SideNav from '../../components/SideNav/SideNav';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './Home.css';


const MAX_OPEN_CHATS = 8;

const readOpenChats = () => {
    try {
        const parsed = JSON.parse(sessionStorage.getItem('openChats'));
        return Array.isArray(parsed) ? parsed.filter((chat) => chat?.id) : [];
    } catch {
        return [];
    }
};

export default function Home({ team }) {
    const [selectedChat, setSelectedChat] = useState(null);
    const [openChats, setOpenChats] = useState(readOpenChats);
    const [isAIOpen, setIsAIOpen] = useState(false);

    const [view, setView] = useState(() => {
        try {
            return localStorage.getItem('channelsCollapsed') === '1'
                ? 'channels-collapsed'
                : 'normal';
        } catch {
            return 'normal';
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('channelsCollapsed', view === 'channels-collapsed' ? '1' : '0');
        } catch {
            /* ignore */
        }
    }, [view]);

    useEffect(() => {
        try {
            sessionStorage.setItem('openChats', JSON.stringify(openChats));
        } catch {
            /* ignore */
        }
    }, [openChats]);

    useEffect(() => {
        setIsAIOpen(false);
    }, [selectedChat?.id]);

   
    const handleOpenAI = () => {
        if (!selectedChat) {
            toast.info('Open a chat first to use the AI Assistant.');
            return;
        }
        setIsAIOpen(true);
    };

    const addToOpenChats = (chat) =>
        setOpenChats((prev) => {
            if (prev.some((c) => c.id === chat.id)) {
                return prev.map((c) => (c.id === chat.id ? { ...c, ...chat } : c));
            }
            return [...prev, chat].slice(-MAX_OPEN_CHATS);
        });

    const removeOpenChat = (chatId) => {
        setOpenChats((prev) => prev.filter((c) => c.id !== chatId));
        setSelectedChat((current) => (current?.id === chatId ? null : current));
        try {
            const saved = JSON.parse(sessionStorage.getItem('selectedChat'));
            if (saved?.id === chatId) sessionStorage.removeItem('selectedChat');
        } catch {
            /* ignore */
        }
    };


    const reorderOpenChats = (fromId, toId) =>
        setOpenChats((prev) => {
            const from = prev.findIndex((c) => c.id === fromId);
            const to = prev.findIndex((c) => c.id === toId);
            if (from === -1 || to === -1 || from === to) return prev;
            const next = [...prev];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved);
            return next;
        });

    useEffect(() => {
        const savedChat = sessionStorage.getItem('selectedChat');
        if (savedChat) {
            try {
                const parsed = JSON.parse(savedChat);
                if (parsed?.id) {
                    setSelectedChat(parsed);
                    addToOpenChats(parsed);
                }
            } catch (error) {
                toast.error(`Failed to parse chat from sessionStorage: ${error}`);
            }
        }

        const handleOpenDirectChat = (event) => {
            const chat = event.detail;
            if (chat) {
                setSelectedChat(chat);
                addToOpenChats(chat);
            }
        };


        const handleChatGone = (event) => {
            const id = event.detail?.leftId || event.detail?.deletedId;
            if (id) removeOpenChat(id);
        };

        window.addEventListener('open-direct-chat', handleOpenDirectChat);
        window.addEventListener('channels-changed', handleChatGone);
        window.addEventListener('direct-chats-changed', handleChatGone);
        return () => {
            window.removeEventListener('open-direct-chat', handleOpenDirectChat);
            window.removeEventListener('channels-changed', handleChatGone);
            window.removeEventListener('direct-chats-changed', handleChatGone);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleSelectChannel = (channel) => {
        if (!channel) {
            setSelectedChat(null);
            return;
        }
        setSelectedChat(channel);
        addToOpenChats(channel);
        try {
            sessionStorage.setItem('selectedChat', JSON.stringify(channel));
        } catch (error) {
            toast.error(`Failed to save chat to sessionStorage: ${error}`);
        }
    };

    
    const handleMinimizeChat = () => {
        setSelectedChat(null);
        sessionStorage.removeItem('selectedChat');
        setView((v) => (v === 'chat-expanded' ? 'normal' : v));
    };

    const toggle = (target) => setView((v) => (v === target ? 'normal' : target));

    const channelsClass = [
        'home-channels',
        view === 'channels-collapsed' ? 'collapsed' : '',
        view === 'chat-expanded' ? 'hidden' : '',
    ].join(' ').trim();

    const dockChats = openChats.filter((chat) => chat.id !== selectedChat?.id);

    return (
        <div className="home">
            <aside className={channelsClass}>
                <SideNav
                    team={team}
                    onSelectChannel={handleSelectChannel}
                    collapsed={view === 'channels-collapsed'}
                    onToggleCollapse={() => toggle('channels-collapsed')}
                    onOpenAI={handleOpenAI}
                    hasActiveChat={!!selectedChat}
                />
            </aside>

            <main className="home-main">
                <div
                    className="home-chat-area"
                    style={{
                        position: 'relative',
                        display: 'flex',
                        flex: '1 1 0',
                        flexDirection: 'column',
                        minWidth: 0,
                        minHeight: 0,
                    }}
                >
                    {selectedChat ? (
                        <Chat
                            key={selectedChat.id}
                            channel={selectedChat}
                            onClose={() => {
                                removeOpenChat(selectedChat.id);
                                setView((v) => (v === 'chat-expanded' ? 'normal' : v));
                            }}
                            onMinimize={handleMinimizeChat}
                            isExpanded={view === 'chat-expanded'}
                            onToggleExpand={() => toggle('chat-expanded')}
                            isAIOpen={isAIOpen}
                            onCloseAI={() => setIsAIOpen(false)}
                        />
                    ) : (
                        <EmptyChatState />
                    )}
                </div>

                <ChatDock
                    chats={dockChats}
                    onOpen={handleSelectChannel}
                    onClose={removeOpenChat}
                    onReorder={reorderOpenChats}
                />
            </main>
        </div>
    );
}

Home.propTypes = {
    team: PropTypes.shape({
        name: PropTypes.string.isRequired,
        owner: PropTypes.string,
        id: PropTypes.string,
        createdOn: PropTypes.string,
        members: PropTypes.oneOfType([
            PropTypes.arrayOf(PropTypes.string),
            PropTypes.object,
        ]),
    }),
};