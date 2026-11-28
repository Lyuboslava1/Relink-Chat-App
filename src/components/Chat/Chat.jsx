import PropTypes from 'prop-types';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppContext } from '../../state/app.context';
import { deleteMessage, sendMessage, sentMessageSaveInChannels, updateMessage, forwardMessage } from '../../services/chat.service';
import { toggleMessageReaction, getLastMessage, getUserTimestamp, lastSentMessage, updateUserTimestamp } from '../../services/users.service';
import { getChannelsMembersByID, deleteDirectChat, getDirectChatPartner } from '../../services/channels.service';
import { db } from '../../config/firebase-config';
import { equalTo, get, onValue, orderByChild, query, ref } from 'firebase/database';
import { ChannelInfo } from '../ChannelInfo/ChannelInfo';
import GifSelector from '../GifSelector/GifSelector';
import UserProfileModal from '../UserProfileModal/UserProfileModal';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../Chat/Chat.css';
import AIAssistant from '../AIAssistant/AIAssistant';

const AVATAR_COLORS = ['#5865f2', '#3ba55d', '#faa61a', '#eb459e', '#ed4245', '#9b59b6', '#1abc9c'];
const GROUP_WINDOW_MS = 7 * 60 * 1000;

const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_DATA_LENGTH = 1_200_000;

const MIN_WIDTH = 320;
const MIN_HEIGHT = 360;

const reactionEmojis = [
    { key: 'like', emoji: '👍' },
    { key: 'love', emoji: '❤️' },
    { key: 'laugh', emoji: '😂' },
    { key: 'wow', emoji: '😮' },
    { key: 'sad', emoji: '😢' },
    { key: 'fire', emoji: '🔥' },
];

const composerEmojis = [
    '😀', '😂', '😍', '🥰',
    '😊', '😉', '😎', '😭',
    '😢', '😮', '🔥', '❤️',
    '👍', '👎', '🎉', '💯',
    '🙏', '👏', '🤔', '🥳'
];

const colorFor = (name = '') => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

const timeOf = (ts) =>
    new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const formatStamp = (ts) => {
    const date = new Date(ts);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
        return `Today at ${timeOf(ts)}`;
    }

    if (date.toDateString() === yesterday.toDateString()) {
        return `Yesterday at ${timeOf(ts)}`;
    }

    return date.toLocaleDateString();
};

const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

const imageToDataUrl = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onerror = () => reject(new Error('Could not read the file.'));

        reader.onload = () => {
            if (file.type === 'image/gif') {
                return reader.result.length <= MAX_IMAGE_DATA_LENGTH
                    ? resolve(reader.result)
                    : reject(new Error('This GIF is too large. Use one under 1 MB.'));
            }

            const img = new Image();

            img.onerror = () => reject(new Error('This file is not a valid image.'));

            img.onload = () => {
                const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';

                for (const [maxSide, quality] of [[1280, 0.82], [960, 0.72], [640, 0.65]]) {
                    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                    const canvas = document.createElement('canvas');

                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);

                    canvas.getContext('2d').drawImage(
                        img,
                        0,
                        0,
                        canvas.width,
                        canvas.height
                    );

                    const dataUrl = canvas.toDataURL(outType, quality);

                    if (dataUrl.length <= MAX_IMAGE_DATA_LENGTH) {
                        return resolve(dataUrl);
                    }
                }

                reject(new Error('This image is too large even after shrinking it.'));
            };

            img.src = reader.result;
        };

        reader.readAsDataURL(file);
    });



export default function Chat({
    channel,
    onClose,
    onMinimize,
    isExpanded = false,
    onToggleExpand,
    isAIOpen = false,
    onCloseAI = () => {}
}) {
    const { userData } = useContext(AppContext);

    const [currentChat, setCurrentChat] = useState(channel || null);
    const [currentTeam, setCurrentTeam] = useState({});
    const [message, setMessage] = useState({
        message: '',
        gif: '',
        image: null
    });

    const [currentMessages, setCurrentMessages] = useState([]);
    const [photoUrls, setPhotoUrls] = useState({});
    const [isChannelInfoVisible, setIsChannelInfoVisible] = useState(false);
    const [isGifSelectorVisible, setIsGifSelectorVisible] = useState(false);
    const [unreadMessages, setUnreadMessages] = useState([]);
    const [lastMessageSent, setLastMessageSent] = useState('');
    const [editingMessageId, setEditingMessageId] = useState(null);
    const [editingMessageContent, setEditingMessageContent] = useState('');
    const [profileUsername, setProfileUsername] = useState(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [blockedByPartner, setBlockedByPartner] = useState(false);
    const [blockedByMe, setBlockedByMe] = useState(false);

    const [size, setSize] = useState(null);
    const [isResizing, setIsResizing] = useState(false);
    const [needsPositioning] = useState(false);
    const resizeAnchorRef = useRef(null);

    const [lightboxSrc, setLightboxSrc] = useState(null);
    const [processingImage, setProcessingImage] = useState(false);

    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [forwardingMessage, setForwardingMessage] = useState(null);
    const [availableChats, setAvailableChats] = useState([]);
    const [selectedForwardChats, setSelectedForwardChats] = useState([]);
    const [forwardSearch, setForwardSearch] = useState('');
    const [forwardLoading, setForwardLoading] = useState(false);

    const chatRef = useRef(null);
    const suppressClickRef = useRef(false);
    const bottomRef = useRef(null);
    const messagesRef = useRef(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);
    const gifSelectorRef = useRef(null);

    useEffect(() => {
        setPosition({ x: 0, y: 0 });
        setSize(null);
    }, [isExpanded]);

    useEffect(() => {
        setCurrentChat(channel || null);
    }, [channel]);

    useEffect(() => {
        const loadLastMessage = async () => {
            if (userData && currentChat?.id) {
                const lastMessageId = await getLastMessage(
                    userData.username,
                    currentChat.id
                );
                setLastMessageSent(lastMessageId);
            }
        };

        loadLastMessage();
    }, [userData, currentChat]);

    useEffect(() => {
        const savedTeam = localStorage.getItem('selectedTeam');

        if (savedTeam) {
            try {
                setCurrentTeam(JSON.parse(savedTeam));
            } catch {
                setCurrentTeam({});
            }
        }

        if (!currentChat?.id || !userData?.username) return;

        const messagesDbRef = ref(db, 'messages');
        const messagesQuery = query(
            messagesDbRef,
            orderByChild('channelId'),
            equalTo(currentChat.id)
        );

        const unsubscribe = onValue(messagesQuery, async (snapshot) => {
            const messagesData = snapshot.val();

            if (messagesData) {
                try {
                    const allMessagesInChat = Object.entries(messagesData).map(
                        ([key, value]) => ({
                            id: key,
                            ...value
                        })
                    );

                    const userTimestamp =
                        await getUserTimestamp(currentChat.id, userData.username) || 0;

                    const allUnreadMessages = allMessagesInChat.filter(
                        (m) => m.createdOn > userTimestamp
                    );

                    setUnreadMessages(allUnreadMessages);
                    setCurrentMessages(allMessagesInChat);
                    
                    await updateUserTimestamp(
                        currentChat.id,
                        userData.username
                    );
                } catch (error) {
                    console.error(`Failed to load messages: ${error}`);
                }
            } else {
                setUnreadMessages([]);
                setCurrentMessages([]);
            }
        });

        return () => unsubscribe();
    }, [currentChat, userData]);

    const takeSenderPhoto = async (senderUsername) => {
        try {
            const snapshot = await get(
                ref(db, `users/${senderUsername}/photoURL`)
            );
            return snapshot.val() || null;
        } catch {
            return null;
        }
    };

    useEffect(() => {
        const fetchPhotoUrls = async () => {
            const newPhotoUrls = { ...photoUrls };

            for (const msg of currentMessages) {
                if (msg.senderUsername && !newPhotoUrls[msg.senderUsername]) {
                    const url = await takeSenderPhoto(msg.senderUsername);
                    newPhotoUrls[msg.senderUsername] = url;
                }
            }

            setPhotoUrls(newPhotoUrls);
        };

        if (currentMessages.length > 0) {
            fetchPhotoUrls();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentMessages]);

    const messages = useMemo(
        () => [...currentMessages].sort((a, b) => a.createdOn - b.createdOn),
        [currentMessages]
    );

    const firstUnreadId = useMemo(() => {
        const fromOthers = unreadMessages
            .filter((m) => m.senderUsername !== userData?.username)
            .sort((a, b) => a.createdOn - b.createdOn);

        return fromOthers[0]?.id ?? null;
    }, [unreadMessages, userData]);

    const scrollToBottom = () => {
        const el = messagesRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    };

  const prevCountRef = useRef(0);
const prevChatIdRef = useRef(null);

useEffect(() => {
    const chatChanged = prevChatIdRef.current !== currentChat?.id;
    const grew = messages.length > prevCountRef.current;

    if (chatChanged || grew) scrollToBottom();

    prevCountRef.current = messages.length;
    prevChatIdRef.current = currentChat?.id;
}, [messages.length, currentChat?.id]);

    useEffect(() => {
        scrollToBottom();
    }, [isExpanded]);

    useEffect(() => {
        const el = textareaRef.current;

        if (el) {
            el.style.height = 'auto';
            el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
        }
    }, [message.message]);

    const handleDragStart = (e) => {
        if (
            isExpanded ||
            isFullscreen ||
            e.button !== 0 ||
            e.target.closest('.dc-header-actions')
        ) return;

        const el = chatRef.current;
        if (!el) return;

        const rect = el.getBoundingClientRect();
        const start = { x: e.clientX, y: e.clientY };
        const origin = { ...position };

        const baseLeft = rect.left - origin.x;
        const baseTop = rect.top - origin.y;

        let moved = false;

        const onMove = (ev) => {
            const dx = ev.clientX - start.x;
            const dy = ev.clientY - start.y;

            if (!moved && Math.hypot(dx, dy) < 4) return;

            moved = true;
            setIsDragging(true);

            const currentRect = el.getBoundingClientRect();

            const clampedX = clamp(
                origin.x + dx,
                -baseLeft,
                window.innerWidth - baseLeft - currentRect.width
            );

            const clampedY = clamp(
                origin.y + dy,
                -baseTop,
                window.innerHeight - baseTop - currentRect.height
            );

            setPosition({ x: clampedX, y: clampedY });
        };

        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);

            if (moved) {
                suppressClickRef.current = true;
                setTimeout(() => {
                    suppressClickRef.current = false;
                }, 0);
            }

            setIsDragging(false);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    useEffect(() => {
        const el = chatRef.current;
        if (!el || isExpanded || isFullscreen) return;

        const rect = el.getBoundingClientRect();
        const windowHeight = window.innerHeight;
        const windowWidth = window.innerWidth;

        let newX = position.x;
        let newY = position.y;
        let hasChanged = false;

        if (rect.bottom > windowHeight - 10) {
            newY -= rect.bottom - (windowHeight - 10);
            hasChanged = true;
        }

        if (rect.top < 10) {
            newY += 10 - rect.top;
            hasChanged = true;
        }

        if (rect.right > windowWidth - 10) {
            newX -= rect.right - (windowWidth - 10);
            hasChanged = true;
        }

        if (rect.left < 10) {
            newX += 10 - rect.left;
            hasChanged = true;
        }

        if (hasChanged) {
            setPosition({ x: newX, y: newY });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size, isExpanded, isFullscreen]);

    const handleResizeStart = (e) => {
        if (e.button !== 0) return;

        e.preventDefault();
        e.stopPropagation();

        const el = chatRef.current;
        if (!el) return;

        const rect = el.getBoundingClientRect();
        const start = { x: e.clientX, y: e.clientY };
        const startSize = { w: rect.width, h: rect.height };

        const maxW = Math.max(MIN_WIDTH, window.innerWidth - rect.left);
        const maxH = Math.max(MIN_HEIGHT, window.innerHeight - rect.top);

        resizeAnchorRef.current = {
            left: rect.left,
            top: rect.top
        };

        document.body.style.userSelect = 'none';
        setIsResizing(true);

        const onMove = (ev) => {
            setSize({
                w: clamp(startSize.w + ev.clientX - start.x, MIN_WIDTH, maxW),
                h: clamp(startSize.h + ev.clientY - start.y, MIN_HEIGHT, maxH)
            });
        };

        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);

            document.body.style.userSelect = '';
            resizeAnchorRef.current = null;
            setIsResizing(false);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    useLayoutEffect(() => {
        const anchor = resizeAnchorRef.current;
        const el = chatRef.current;

        if (!anchor || !el) return;

        const rect = el.getBoundingClientRect();
        const dx = anchor.left - rect.left;
        const dy = anchor.top - rect.top;

        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
            setPosition((p) => ({
                x: p.x + dx,
                y: p.y + dy
            }));
        }
    }, [size]);

    const toggleFullscreen = () => {
        setIsFullscreen((v) => !v);
    };

    useEffect(() => {
        if (!isFullscreen) return;

        const handleKeyDown = (e) => {
            if (e.key !== 'Escape') return;

            if (
                editingMessageId ||
                lightboxSrc ||
                isChannelInfoVisible ||
                profileUsername ||
                isGifSelectorVisible ||
                forwardingMessage
            ) return;

            setIsFullscreen(false);
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [
        isFullscreen,
        editingMessageId,
        lightboxSrc,
        isChannelInfoVisible,
        profileUsername,
        isGifSelectorVisible,
        forwardingMessage
    ]);

    useEffect(() => {
        scrollToBottom();
    }, [isFullscreen]);

    const handleMinimize = () => {
        if (isFullscreen) setIsFullscreen(false);
        if (onMinimize) onMinimize(currentChat);
    };

    const customSize = !isExpanded && size;

    const chatStyle = {
        transform: !isExpanded && (position.x || position.y)
            ? `translate(${position.x}px, ${position.y}px)`
            : undefined,
        ...(needsPositioning ? { position: 'relative' } : {}),
        ...(customSize
            ? {
                width: `${size.w}px`,
                height: `${size.h}px`,
                maxWidth: 'none',
                maxHeight: 'none',
                display: 'flex',
                flexDirection: 'column'
            }
            : {}),
        ...(isFullscreen
            ? {
                position: 'fixed',
                inset: 0,
                width: '100vw',
                height: '100vh',
                maxWidth: 'none',
                maxHeight: 'none',
                margin: 0,
                transform: 'none',
                borderRadius: 0,
                zIndex: 900,
                display: 'flex',
                flexDirection: 'column'
            }
            : {})
    };

    const messagesStyle = (customSize || isFullscreen)
        ? {
            flex: '1 1 0',
            minHeight: 0,
            height: 'auto',
            maxHeight: 'none'
        }
        : undefined;

    const composerStyle = (customSize || isFullscreen)
        ? { flexShrink: 0 }
        : undefined;

    const handleMessageChange = (key, value) => {
        setMessage((prev) => ({
            ...prev,
            [key]: value,
            ...(key === 'gif' && value ? { image: null } : {})
        }));

        if (key === 'gif') {
            setIsGifSelectorVisible(false);
        }
    };

    const handleAIText = (text) => {
    setMessage((prev) => ({
        ...prev,
        message: text,
        gif: '',
        image: null
    }));

    setIsGifSelectorVisible(false);

    requestAnimationFrame(() => {
        textareaRef.current?.focus();
    });
};

    const attachImage = async (file) => {
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            return toast.warn('Only image files can be attached.');
        }

        if (file.size > MAX_IMAGE_INPUT_BYTES) {
            return toast.warn('That image is too big. Choose one under 15 MB.');
        }

        setProcessingImage(true);

        try {
            const dataUrl = await imageToDataUrl(file);

            setMessage((prev) => ({
                ...prev,
                image: dataUrl,
                gif: ''
            }));
        } catch (error) {
            toast.error(error.message || 'Could not attach the image.');
        } finally {
            setProcessingImage(false);
        }
    };

    const handleFilePick = (e) => {
        attachImage(e.target.files?.[0]);
        e.target.value = '';
    };

    const handlePaste = (e) => {
        const file = [...(e.clipboardData?.files || [])].find(
            (f) => f.type.startsWith('image/')
        );

        if (file) {
            e.preventDefault();
            attachImage(file);
        }
    };

    const handleGifSelected = (gif) => {
        const url = typeof gif === 'string'
            ? gif
            : (
                gif?.images?.fixed_height?.url ||
                gif?.images?.original?.url ||
                gif?.url ||
                ''
            );

        if (!url) {
            return toast.error('Could not use that GIF.');
        }

        handleMessageChange('gif', url);
    };

    const partner = currentChat?.isDirect
        ? (
            getDirectChatPartner(currentChat.id, userData?.username) ||
            currentChat.name
        )
        : null;

    useEffect(() => {
        if (!currentChat?.isDirect || !partner || !userData?.username) {
            setBlockedByPartner(false);
            return;
        }

        const blockRef = ref(
            db,
            `users/${partner}/blocked/${userData.username}`
        );

        const unsubscribe = onValue(
            blockRef,
            (snap) => setBlockedByPartner(snap.exists()),
            () => setBlockedByPartner(false)
        );

        return () => unsubscribe();
    }, [currentChat?.isDirect, partner, userData?.username]);

    useEffect(() => {
        if (!currentChat?.isDirect || !partner || !userData?.username) {
            setBlockedByMe(false);
            return;
        }

        const blockRef = ref(
            db,
            `users/${userData.username}/blocked/${partner}`
        );

        const unsubscribe = onValue(
            blockRef,
            (snap) => setBlockedByMe(snap.exists()),
            () => setBlockedByMe(false)
        );

        return () => unsubscribe();
    }, [currentChat?.isDirect, partner, userData?.username]);

    const isBlocked = blockedByPartner || blockedByMe;

    const canSend =
        Boolean(message.message.trim() || message.gif || message.image) &&
        !processingImage &&
        !isBlocked;

   const handleSendMessage = async (e) => {
    e.preventDefault();

    if (blockedByMe) {
        return toast.error("You blocked this user. Unblock them to send messages.");
    }

    if (blockedByPartner) {
        return toast.error("You can't send messages to this user.");
    }

    if (!canSend) {
        return toast.warn("Message can not be empty!");
    }

    
    const draft = message;
    setMessage({ message: '', gif: '', image: null });

    try {
        const sentMessage = {
            ...draft,
            message: draft.message.trim(),
            teamID: currentChat.isDirect ? '' : (currentTeam.id || ''),
            channelId: currentChat.id,
            senderUsername: userData.username,
            ...(currentChat.isDirect ? { recipientUsername: partner } : {}),
            createdOn: Date.now()
        };

        const messageId = await sendMessage(sentMessage);
        setLastMessageSent(messageId);

        await Promise.all([
            sentMessageSaveInChannels(currentChat.id, messageId),
            lastSentMessage(userData.username, currentChat.id, messageId)
        ]);
    } catch (error) {
        setMessage(draft);
        toast.error(`Message not sent: ${error.message || error}`);
    }
};

    const handleComposerKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (canSend) handleSendMessage(e);
        }
    };

    const handleCloseChat = () => {
        sessionStorage.removeItem('selectedChat');

        if (typeof onClose === 'function') {
            onClose();
        }
    };

    const handleLeftChannel = () => {
        setIsChannelInfoVisible(false);

        window.dispatchEvent(
            new CustomEvent('channels-changed', {
                detail: { leftId: currentChat?.id }
            })
        );

        handleCloseChat();
    };

    const handleDeleteChat = async () => {
        if (!currentChat?.isDirect || !partner) return;

        const confirmation = window.confirm(
            `Remove your chat with ${partner}? It will disappear from your list. The messages are kept and ${partner} is not affected.`
        );

        if (!confirmation) return;

        try {
            const id = await deleteDirectChat(userData.username, partner);

            window.dispatchEvent(
                new CustomEvent('direct-chats-changed', {
                    detail: { deletedId: id }
                })
            );

            toast.success('Chat removed from your list.');
        } catch (error) {
            toast.error(`Failed to remove chat: ${error.message || error}`);
        }
    };

    useEffect(() => {
        const handleChatsChanged = (event) => {
            if (
                event.detail?.deletedId &&
                event.detail.deletedId === currentChat?.id
            ) {
                handleCloseChat();
            }
        };

        window.addEventListener('direct-chats-changed', handleChatsChanged);

        return () => window.removeEventListener(
            'direct-chats-changed',
            handleChatsChanged
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentChat?.id, onClose]);

    const handleEditMessage = (messageId, messageContent) => {
        setEditingMessageId(messageId);
        setEditingMessageContent(messageContent);
    };

    const cancelEdit = () => {
        setEditingMessageId(null);
        setEditingMessageContent('');
    };

    const handleUpdateMessage = async (e) => {
        e.preventDefault();

        try {
            if (!editingMessageContent.trim()) {
                return toast.warn("Message cannot be empty!");
            }

            await updateMessage(
                editingMessageId,
                editingMessageContent,
                currentChat.id
            );

            cancelEdit();
        } catch (error) {
            toast.error(`Failed to update message: ${error}`);
        }
    };

    const handleDeleteMessage = async (messageId) => {
        const confirmation = window.confirm(
            'Are you sure you want to permanently delete message?'
        );

        if (confirmation) {
            try {
                await deleteMessage(
                    userData.username,
                    currentChat.id,
                    messageId
                );

                setCurrentMessages((prev) =>
                    prev.filter((m) => m.id !== messageId)
                );
            } catch (error) {
                toast.error(`Failed to delete message: ${error}`);
            }
        }

        cancelEdit();
    };

    const toggleGifSelector = () => {
        setIsGifSelectorVisible(!isGifSelectorVisible);
    };

    const displayName = currentChat?.isDirect
        ? partner
        : currentChat?.name;

    const chatName = displayName
        ? displayName.toLowerCase()
        : '';

    const handleHeaderClick = () => {
        if (suppressClickRef.current) return;

        if (currentChat?.isDirect) {
            if (partner) setProfileUsername(partner);
        } else {
            setIsChannelInfoVisible(true);
        }
    };

    
    const insertEmoji = (emoji) => {
        const textarea = textareaRef.current;

        if (!textarea) {
            setMessage((prev) => ({
                ...prev,
                message: prev.message + emoji
            }));

            setShowEmojiPicker(false);
            return;
        }

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;

        const newText =
            message.message.slice(0, start) +
            emoji +
            message.message.slice(end);

        setMessage((prev) => ({
            ...prev,
            message: newText
        }));

        setShowEmojiPicker(false);

        requestAnimationFrame(() => {
            textarea.focus();
            const cursor = start + emoji.length;
            textarea.setSelectionRange(cursor, cursor);
        });
    };

    const handleReaction = async (messageId, emoji) => {
        try {
            await toggleMessageReaction(
                messageId,
                emoji,
                userData.username
            );
        } catch (error) {
            toast.error(`Reaction failed: ${error.message || error}`);
        }
    };

    const openForwardDialog = async (msg) => {
        try {
            const snapshot = await get(
                ref(db, `users/${userData.username}/channels`)
            );

            const channelIds = snapshot.exists()
                ? Object.keys(snapshot.val())
                : [];

            const chats = await Promise.all(
                channelIds.map(async (id) => {
                    const chatSnapshot = await get(
                        ref(db, `channels/${id}`)
                    );

                    if (!chatSnapshot.exists()) return null;

                    const data = chatSnapshot.val();
                    const isDirect = data.isDirect === true || id.startsWith('dm_');
                    const partner = isDirect
                        ? getDirectChatPartner(id, userData.username)
                        : '';

                    return {
                        id,
                        name: partner || data.name || id,
                        isDirect,
                        teamID: data.team || data.teamID || data.teamId || ''
                    };
                })
            );

            const sortedChats = chats.filter(Boolean).sort((a, b) => {
                if (a.isDirect !== b.isDirect) return a.isDirect ? -1 : 1;
                return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
            });

            setAvailableChats(sortedChats);
            setForwardingMessage(msg);
            setSelectedForwardChats([]);
            setForwardSearch('');
        } catch (error) {
            console.error('Open forward dialog error:', error);
            toast.error(`Could not load chats: ${error.message || error}`);
        }
    };

    const toggleForwardChat = (chatId) => {
        setSelectedForwardChats((current) =>
            current.includes(chatId)
                ? current.filter((id) => id !== chatId)
                : [...current, chatId]
        );
    };

    const handleForwardMessage = async () => {
        if (!forwardingMessage || selectedForwardChats.length === 0) {
            toast.warn('Choose at least one chat first.');
            return;
        }

        setForwardLoading(true);

        const targets = availableChats.filter((chat) =>
            selectedForwardChats.includes(chat.id)
        );
        let successCount = 0;
        const failures = [];

        try {
            for (const target of targets) {
                try {
                    const recipientUsername = target.isDirect
                        ? getDirectChatPartner(target.id, userData.username)
                        : '';

                    if (target.isDirect && !recipientUsername) {
                        throw new Error('Could not identify direct chat recipient.');
                    }

                    const messageId = await forwardMessage(
                        forwardingMessage,
                        target.id,
                        userData.username,
                        recipientUsername || '',
                        target.isDirect ? '' : target.teamID
                    );

                    await lastSentMessage(userData.username, target.id, messageId);
                    successCount += 1;
                } catch (error) {
                    console.error(`Forward to ${target.id} failed:`, error);
                    failures.push({ id: target.id, name: target.name });
                }
            }

            if (successCount === targets.length) {
                toast.success(`Message forwarded to ${successCount} ${successCount === 1 ? 'chat' : 'chats'}.`);
                setForwardingMessage(null);
                setSelectedForwardChats([]);
                setForwardSearch('');
            } else if (successCount > 0) {
                toast.warn(`Forwarded to ${successCount} of ${targets.length}. Failed: ${failures.map((item) => item.name).join(', ')}`);
                setSelectedForwardChats(failures.map((item) => item.id));
            } else {
                toast.error(`Forward failed: ${failures.join(', ') || 'Unknown error'}`);
            }
        } finally {
            setForwardLoading(false);
        }
    };

    useEffect(() => {
        if (!showEmojiPicker) return;

        const handleOutsideClick = (event) => {
            if (
                !event.target.closest('.dc-composer-emoji-picker') &&
                !event.target.closest('.dc-emoji-btn') &&
                !event.target.closest('.dc-reaction-picker') &&
                !event.target.closest('.dc-reaction-trigger')
            ) {
                setShowEmojiPicker(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);

        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, [showEmojiPicker]);

    useEffect(() => {
        if (!isGifSelectorVisible) return;

        const handleOutsideClick = (event) => {
            if (
                gifSelectorRef.current &&
                !gifSelectorRef.current.contains(event.target) &&
                !event.target.closest('.dc-gif-btn') // За да не се затваря веднага при клик върху самия бутон "GIF"
            ) {
                setIsGifSelectorVisible(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
        };
    }, [isGifSelectorVisible]);


    return (
        <div
            ref={chatRef}
            className={`dc-chat ${isExpanded ? 'is-expanded' : ''} ${isFullscreen ? 'is-fullscreen' : ''}`}
            style={chatStyle}
        >
            <div
                className="dc-header"
                onPointerDown={handleDragStart}
                style={{
                    cursor: (isExpanded || isFullscreen)
                        ? 'default'
                        : (isDragging ? 'grabbing' : 'grab'),
                    touchAction: 'none',
                    userSelect: 'none'
                }}
            >
                <button
                    type="button"
                    className="dc-header-title"
                    onClick={handleHeaderClick}
                    aria-label={currentChat?.isDirect ? 'User profile' : 'Channel info'}
                >
                    <span className="dc-hash" aria-hidden="true">
                        {currentChat?.isDirect ? '@' : '#'}
                    </span>
                    <span>{chatName || 'Loading...'}</span>
                </button>

                <div className="dc-header-actions">
                    {currentChat?.isDirect && (
                        <button
                            type="button"
                            onClick={handleDeleteChat}
                            className="dc-icon-btn dc-icon-danger"
                            title="Remove chat"
                            aria-label="Remove chat"
                        >
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.8M9.2 7v3.8" />
                            </svg>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={toggleFullscreen}
                        className="dc-icon-btn"
                        title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
                        aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            {isFullscreen ? (
                                <path d="M6 2.5V6H2.5M10 2.5V6h3.5M6 13.5V10H2.5M10 13.5V10h3.5" />
                            ) : (
                                <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
                            )}
                        </svg>
                    </button>

                    {onMinimize && (
                        <button
                            type="button"
                            onClick={handleMinimize}
                            className="dc-icon-btn"
                            title="Minimize to the bar below"
                            aria-label="Minimize chat"
                        >
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M3.5 12h9" />
                            </svg>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleCloseChat}
                        className="dc-icon-btn dc-icon-danger"
                        title="Close chat"
                        aria-label="Close chat"
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M4 4l8 8M12 4l-8 8" />
                        </svg>
                    </button>
                </div>
            </div>

            <div
                className="dc-messages"
                role="log"
                aria-live="polite"
                ref={messagesRef}
                style={messagesStyle}
            >
                <div className="dc-welcome">
                    <h2>
                        {currentChat?.isDirect
                            ? `Direct message with @${chatName}`
                            : `Welcome to #${chatName}!`}
                    </h2>
                </div>

                {messages.map((m, index) => {
                    const prev = messages[index - 1];
                    const isOwn = m.senderUsername === userData.username;

                    const newDay =
                        !prev ||
                        new Date(prev.createdOn).toDateString() !==
                        new Date(m.createdOn).toDateString();

                    const showUnreadLine = m.id === firstUnreadId && index > 0;

                    const grouped =
                        !newDay &&
                        !showUnreadLine &&
                        prev.senderUsername === m.senderUsername &&
                        (m.createdOn - prev.createdOn) < GROUP_WINDOW_MS;

                    const isEditing = editingMessageId === m.id;
                    const canEdit = isOwn && lastMessageSent === m.id;
                    const photo = photoUrls[m.senderUsername];

                    return (
                        <div key={m.id}>
                            {(newDay || showUnreadLine) && (
                                <div className={`dc-divider ${showUnreadLine ? 'is-new' : ''}`}>
                                    {newDay && (
                                        <span className="dc-divider-label">
                                            {new Date(m.createdOn).toLocaleDateString(
                                                undefined,
                                                {
                                                    year: 'numeric',
                                                    month: 'long',
                                                    day: 'numeric'
                                                }
                                            )}
                                        </span>
                                    )}

                                    {showUnreadLine && (
                                        <span className="dc-new-pill">NEW</span>
                                    )}
                                </div>
                            )}

                            <div
                                className={`dc-message ${grouped ? 'is-grouped' : 'has-header'} ${isOwn ? 'is-own' : 'is-other'}`}
                            >
                                <div className="dc-message-left">
                                    {grouped ? (
                                        <span className="dc-hover-time">
                                            {timeOf(m.createdOn)}
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            className="dc-avatar-btn"
                                            onClick={() => setProfileUsername(m.senderUsername)}
                                            aria-label={`Profile of ${m.senderUsername}`}
                                            title="View profile"
                                        >
                                            {photo ? (
                                                <img
                                                    className="dc-avatar"
                                                    src={photo}
                                                    alt=""
                                                />
                                            ) : (
                                                <div
                                                    className="dc-avatar dc-avatar-fallback"
                                                    style={{
                                                        background: colorFor(m.senderUsername)
                                                    }}
                                                >
                                                    {(m.senderUsername || '?')
                                                        .charAt(0)
                                                        .toUpperCase()}
                                                </div>
                                            )}
                                        </button>
                                    )}
                                </div>

                                <div className="dc-message-main">
                                    {!grouped && (
                                        <div className="dc-message-header">
                                            <span className="dc-author">
                                                {m.senderUsername}
                                            </span>

                                            <time
                                                className="dc-timestamp"
                                                title={new Date(m.createdOn).toLocaleString()}
                                            >
                                                {formatStamp(m.createdOn)}
                                            </time>
                                        </div>
                                    )}

                                    {isEditing ? (
                                        <form onSubmit={handleUpdateMessage}>
                                            <input
                                                type="text"
                                                autoFocus
                                                value={editingMessageContent}
                                                onChange={(e) =>
                                                    setEditingMessageContent(e.target.value)
                                                }
                                                onKeyDown={(e) =>
                                                    e.key === 'Escape' && cancelEdit()
                                                }
                                                className="dc-edit-input"
                                            />

                                            <div className="dc-edit-hint">
                                                escape to{' '}
                                                <button
                                                    type="button"
                                                    onClick={cancelEdit}
                                                >
                                                    cancel
                                                </button>
                                                {' • '}
                                                enter to{' '}
                                                <button type="submit">save</button>
                                            </div>
                                        </form>
                                    ) : (
                                        <>
                                            {m.forwardedFrom && (
                                                <div className="dc-forwarded-label">
                                                    ↗ Forwarded from {m.forwardedFrom.senderUsername}
                                                </div>
                                            )}

                                            {m.message && (
                                                <div className="dc-text">
                                                    {m.message}
                                                </div>
                                            )}

                                            {m.gif && (
                                                <img
                                                    src={m.gif}
                                                    alt="GIF"
                                                    className="dc-gif"
                                                    onLoad={scrollToBottom}
                                                />
                                            )}

                                            {m.image && (
                                                <button
                                                    type="button"
                                                    className="dc-image-btn"
                                                    onClick={() => setLightboxSrc(m.image)}
                                                    aria-label="Open image"
                                                >
                                                    <img
                                                        src={m.image}
                                                        alt="Attachment"
                                                        className="dc-image"
                                                        onLoad={scrollToBottom}
                                                    />
                                                </button>
                                            )}

                                            <div className="dc-reactions">
                                                {reactionEmojis.map(({ key, emoji }) => {
                                                    const users = m.reactions?.[key]
                                                        ? Object.keys(m.reactions[key])
                                                        : [];

                                                    if (!users.length) return null;

                                                    const active = users.includes(
                                                        userData.username
                                                    );

                                                    return (
                                                        <button
                                                            key={key}
                                                            type="button"
                                                            className={`dc-reaction ${active ? 'is-active' : ''}`}
                                                            onClick={() =>
                                                                handleReaction(m.id, key)
                                                            }
                                                            title={`${emoji} ${users.length}`}
                                                        >
                                                            {emoji} {users.length}
                                                        </button>
                                                    );
                                                })}

                                                <div className="dc-reaction-add">
                                                    <button
                                                        type="button"
                                                        className="dc-reaction-trigger"
                                                        title="Add reaction"
                                                        onClick={() =>
                                                            setShowEmojiPicker(
                                                                showEmojiPicker === m.id
                                                                    ? false
                                                                    : m.id
                                                            )
                                                        }
                                                    >
                                                        +
                                                    </button>

                                                    {showEmojiPicker === m.id && (
                                                        <div className="dc-reaction-picker">
                                                            {reactionEmojis.map(({ key, emoji }) => (
                                                                <button
                                                                    key={key}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        handleReaction(m.id, key);
                                                                        setShowEmojiPicker(false);
                                                                    }}
                                                                >
                                                                    {emoji}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>

                                {!isEditing && (
                                    <div className="dc-toolbar">
                                        <button
                                            type="button"
                                            title="Forward"
                                            onClick={() => openForwardDialog(m)}
                                        >
                                            Forward
                                        </button>

                                        {isOwn && canEdit && (
                                            <button
                                                type="button"
                                                title="Edit"
                                                onClick={() =>
                                                    handleEditMessage(m.id, m.message)
                                                }
                                            >
                                                Edit
                                            </button>
                                        )}

                                        {isOwn && (
                                            <button
                                                type="button"
                                                title="Delete"
                                                className="is-danger"
                                                onClick={() => handleDeleteMessage(m.id)}
                                            >
                                                Delete
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div ref={bottomRef} />
            </div>

            <div className="dc-composer-wrap" style={composerStyle}>
                {isGifSelectorVisible && (
                    <div className="dc-gif-popup" ref={gifSelectorRef}>
                        <GifSelector onSelect={handleGifSelected} />
                    </div>
                )}

                {message.gif && (
                    <div className="dc-attachment">
                        <img src={message.gif} alt="Selected GIF" />

                        <button
                            type="button"
                            onClick={() => handleMessageChange('gif', '')}
                            aria-label="Remove GIF"
                        >
                            &times;
                        </button>
                    </div>
                )}

                {(message.image || processingImage) && (
                    <div className="dc-attachment">
                        {message.image ? (
                            <img src={message.image} alt="Selected image" />
                        ) : (
                            <span className="dc-attachment-note">
                                Preparing image...
                            </span>
                        )}

                        {message.image && (
                            <button
                                type="button"
                                onClick={() => handleMessageChange('image', null)}
                                aria-label="Remove image"
                            >
                                &times;
                            </button>
                        )}
                    </div>
                )}

                {isBlocked && (
                    <div
                        role="alert"
                        style={{
                            padding: '8px 12px',
                            color: '#ed4245',
                            fontSize: '14px'
                        }}
                    >
                        {blockedByMe
                            ? 'You blocked this user. Unblock them to send messages.'
                            : "You can't send messages to this user."}
                    </div>
                )}

                <form onSubmit={handleSendMessage} className="dc-composer">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFilePick}
                        className="dc-file-input"
                        hidden
                    />

                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isBlocked}
                        className="dc-image-pick"
                        aria-label="Attach an image"
                        title="Attach an image"
                    >
                        <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            aria-hidden="true"
                        >
                            <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5v-3.2l3.5-3.5 2.5 2.5 4-4.8L19 15.7V19ZM8.5 10A1.5 1.5 0 1 1 8.5 7a1.5 1.5 0 0 1 0 3Z" />
                        </svg>
                    </button>

                    <div className="dc-composer-emoji">
                        <button
                            type="button"
                            className="dc-emoji-btn"
                            onClick={() =>
                                setShowEmojiPicker(
                                    showEmojiPicker === 'composer'
                                        ? false
                                        : 'composer'
                                )
                            }
                            disabled={isBlocked}
                            title="Add emoji"
                        >
                            😊
                        </button>

                        {showEmojiPicker === 'composer' && (
                            <div className="dc-composer-emoji-picker">
                                {composerEmojis.map((emoji) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => insertEmoji(emoji)}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <textarea
                        ref={textareaRef}
                        rows={1}
                        placeholder={
                            isBlocked
                                ? "You can't message this user"
                                : `Message ${currentChat?.isDirect
                                    ? '@' + chatName
                                    : '#' + chatName}`
                        }
                        className="dc-composer-input"
                        value={message.message}
                        onChange={(e) =>
                            handleMessageChange('message', e.target.value)
                        }
                        onKeyDown={handleComposerKeyDown}
                        onPaste={handlePaste}
                        disabled={isBlocked}
                    />

                    <button
                        type="button"
                        onClick={toggleGifSelector}
                        disabled={isBlocked}
                        className="dc-gif-btn"
                        aria-label="Choose a GIF"
                    >
                        GIF
                    </button>

                    <button
                        type="submit"
                        disabled={!canSend}
                        className="dc-send-btn"
                        aria-label="Send message"
                    >
                        <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            aria-hidden="true"
                        >
                            <path d="M3.4 20.4 21 12 3.4 3.6l-.01 6.5L15 12 3.39 13.9l.01 6.5Z" />
                        </svg>
                    </button>
                </form>
            </div>

            {!isExpanded && !isFullscreen && (
                <div
                    className="dc-resize-handle"
                    onPointerDown={handleResizeStart}
                    title="Resize"
                    aria-hidden="true"
                    style={{
                        position: 'absolute',
                        right: 0,
                        bottom: 0,
                        width: '16px',
                        height: '16px',
                        cursor: 'nwse-resize',
                        touchAction: 'none',
                        zIndex: 5,
                        background:
                            'linear-gradient(135deg, transparent 0 55%, #80848e 55% 62%, transparent 62% 72%, #80848e 72% 79%, transparent 79%)'
                    }}
                />
            )}

            {lightboxSrc && (
                <div
                    className="dc-lightbox"
                    onClick={() => setLightboxSrc(null)}
                    role="dialog"
                    aria-label="Image preview"
                >
                    <img src={lightboxSrc} alt="Attachment preview" />
                </div>
            )}

            {isChannelInfoVisible && !currentChat?.isDirect && (
                <ChannelInfo
                    channel={currentChat}
                    onClose={() => setIsChannelInfoVisible(false)}
                    onLeave={handleLeftChannel}
                />
            )}

            {profileUsername && (
                <UserProfileModal
                    username={profileUsername}
                    onClose={() => setProfileUsername(null)}
                />
            )}

          {forwardingMessage && (
                <div
                    className="dc-forward-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !forwardLoading) {
                            setForwardingMessage(null);
                        }
                    }}
                >
                    <section
                        className="dc-forward-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="dc-forward-title"
                    >
                        <div className="dc-forward-header">
                            <div>
                                <span className="dc-forward-eyebrow">SHARE MESSAGE</span>
                                <h3 id="dc-forward-title">Forward message</h3>
                                <p>Select one or more conversations</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setForwardingMessage(null)}
                                disabled={forwardLoading}
                                aria-label="Close"
                            >
                                ×
                            </button>
                        </div>

                        <div className="dc-forward-preview">
                            <div className="dc-forward-preview-mark" aria-hidden="true">↗</div>
                            <div className="dc-forward-preview-content">
                                <span className="dc-forward-preview-label">
                                    {forwardingMessage.senderUsername
                                        ? `From @${forwardingMessage.senderUsername}`
                                        : 'Forwarded message'}
                                </span>
                                <p>
                                    {forwardingMessage.message ||
                                        (forwardingMessage.gif
                                            ? 'GIF attachment'
                                            : forwardingMessage.image
                                                ? 'Image attachment'
                                                : 'Attachment')}
                                </p>
                            </div>
                        </div>

                        <div className="dc-forward-picker-heading">
                            <label htmlFor="dc-forward-search">Send to</label>
                            <span>{selectedForwardChats.length} selected</span>
                        </div>

                        <div className="dc-forward-search-wrap">
                            <span aria-hidden="true">⌕</span>
                            <input
                                id="dc-forward-search"
                                type="search"
                                placeholder="Search people and channels..."
                                value={forwardSearch}
                                onChange={(event) => setForwardSearch(event.target.value)}
                                autoFocus
                            />
                            {forwardSearch && (
                                <button
                                    type="button"
                                    onClick={() => setForwardSearch('')}
                                    aria-label="Clear search"
                                >
                                    ×
                                </button>
                            )}
                        </div>

                        <div className="dc-forward-list" aria-label="Available conversations">
                            {availableChats
                                .filter((chat) =>
                                    chat.name.toLowerCase().includes(forwardSearch.trim().toLowerCase())
                                )
                                .map((chat) => {
                                    const selected = selectedForwardChats.includes(chat.id);
                                    const initials = chat.name.replace(/^@/, '').slice(0, 2).toUpperCase();
                                    return (
                                        <button
                                            type="button"
                                            key={chat.id}
                                            className={`dc-forward-chat ${selected ? 'is-selected' : ''}`}
                                            onClick={() => toggleForwardChat(chat.id)}
                                            aria-pressed={selected}
                                            disabled={forwardLoading}
                                        >
                                            <span className={`dc-forward-avatar ${chat.isDirect ? 'is-direct' : 'is-channel'}`}>
                                                {chat.isDirect ? initials : '#'}
                                            </span>
                                            <span className="dc-forward-chat-copy">
                                                <strong>{chat.name}</strong>
                                                <small>{chat.isDirect ? 'Direct message' : 'Channel'}</small>
                                            </span>
                                            <span className="dc-forward-check" aria-hidden="true">
                                                {selected ? '✓' : ''}
                                            </span>
                                        </button>
                                    );
                                })}

                            {availableChats.length === 0 && (
                                <div className="dc-forward-empty">No conversations available.</div>
                            )}

                            {availableChats.length > 0 &&
                                !availableChats.some((chat) =>
                                    chat.name.toLowerCase().includes(forwardSearch.trim().toLowerCase())
                                ) && (
                                    <div className="dc-forward-empty">No matches for “{forwardSearch}”.</div>
                                )}
                        </div>

                        <div className="dc-forward-actions">
                            <button
                                type="button"
                                className="dc-forward-btn dc-forward-cancel"
                                onClick={() => setForwardingMessage(null)}
                                disabled={forwardLoading}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="dc-forward-btn dc-forward-submit"
                                onClick={handleForwardMessage}
                                disabled={selectedForwardChats.length === 0 || forwardLoading}
                            >
                                {forwardLoading
                                    ? 'Forwarding…'
                                    : `Forward${selectedForwardChats.length ? ` · ${selectedForwardChats.length}` : ''}`}
                            </button>
                        </div>
                    </section>
                </div>
            )}

            {isAIOpen && (
                <AIAssistant
                    messages={messages}
                    draft={message.message}
                    onClose={onCloseAI}
                    onInsertReply={handleAIText}
                    onApplyRewrite={handleAIText}
                />
            )}
        </div>
    );
}

Chat.propTypes = {
    channel: PropTypes.object,
    onClose: PropTypes.func,
    onMinimize: PropTypes.func,
    isExpanded: PropTypes.bool,
    onToggleExpand: PropTypes.func,
    isAIOpen: PropTypes.bool,
    onCloseAI: PropTypes.func
};