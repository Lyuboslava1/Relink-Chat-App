import { useEffect, useState, useContext } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { getUserByUsername } from '../../services/users.service';
import { AppContext } from '../../state/app.context';
import { defaultPhotoUrl } from '../../common/constants';
import { db } from '../../config/firebase-config';
import { ref, get, set, remove } from 'firebase/database';
import { toast } from 'react-toastify';
import PresenceDot from '../PresenceDot/PresenceDot';
import 'react-toastify/dist/ReactToastify.css';
import './UserProfileModal.css';

export default function UserProfileModal({ username, onClose }) {
    const { userData } = useContext(AppContext);
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isBlocked, setIsBlocked] = useState(false);

   
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const data = await getUserByUsername(username);
                if (!cancelled) setUser(data);
            } catch (error) {
                console.error('Failed to load profile:', error);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [username]);

   
    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (userData?.username && username && userData.username !== username) {
                try {
                    const blockRef = ref(db, `users/${userData.username}/blocked/${username}`);
                    const snapshot = await get(blockRef);
                    if (!cancelled) {
                        setIsBlocked(snapshot.exists());
                    }
                } catch (error) {
                    console.error('Failed to check block status:', error);
                }
            }
        })();
        return () => { cancelled = true; };
    }, [userData, username]);

  
    const handleToggleBlock = async () => {
        if (!userData?.username) return;
        try {
            const blockRef = ref(db, `users/${userData.username}/blocked/${username}`);
            if (isBlocked) {
                await remove(blockRef);
                setIsBlocked(false);
                toast.success(`Отблокирахте ${username}`);
            } else {
                await set(blockRef, true);
                setIsBlocked(true);
                toast.success(`Блокирахте ${username}`);
            }
        } catch (error) {
            console.error('Failed to update block status:', error);
            toast.error('Грешка при обновяване на статуса.');
        }
    };

    
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const joined = user?.createdOn
        ? new Date(user.createdOn).toLocaleDateString('bg-BG', { year: 'numeric', month: 'long', day: 'numeric' })
        : null;

    const canBlock = userData?.username && userData.username !== username;

    return createPortal(
        <div
            className="upm-overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div role="dialog" aria-modal="true" aria-label={`Профил на ${username}`} className="upm-modal">
                <div className="upm-top">
                    <h2 className="upm-title">Профил</h2>
                    <button type="button" className="upm-close" onClick={onClose} aria-label="Затвори">
                        &times;
                    </button>
                </div>

                {loading ? (
                    <div className="upm-empty">Зареждане...</div>
                ) : !user ? (
                    <div className="upm-empty">Потребителят не е намерен.</div>
                ) : (
                    <>
                        <div className="upm-header">
                    <div className="upm-avatar-wrap">
                        <img
                            src={user.photoURL || defaultPhotoUrl}
                            alt={user.username}
                            className="upm-avatar"
                        />
                        <PresenceDot username={user.username} />
                    </div>

                    <div className="upm-identity">
                        <h3 className="upm-username">{user.username}</h3>
                        {joined && <p className="upm-hint">Член от {joined}</p>}
                    </div>
                </div>

                        <div className="upm-section">
                            <div className="upm-field">
                                <span className="upm-label">Имейл</span>
                                <span className="upm-value">{user.email || '—'}</span>
                            </div>
                            <div className="upm-field">
                                <span className="upm-label">Телефон</span>
                                <span className="upm-value">{user.phone || '—'}</span>
                            </div>
                        </div>

                        {/* Бутон за блокиране / отблокиране */}
                        {canBlock && (
                            <div className="upm-footer" style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    onClick={handleToggleBlock}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: '4px',
                                        border: '0',
                                        fontWeight: '500',
                                        cursor: 'pointer',
                                        background: isBlocked ? '#4e5058' : '#ed4245',
                                        color: '#fff',
                                        transition: 'background 0.15s ease'
                                    }}
                                >
                                    {isBlocked ? `Отблокирай ${username}` : `Блокирай ${username}`}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>,
        document.body
    );
}

UserProfileModal.propTypes = {
    username: PropTypes.string.isRequired,
    onClose: PropTypes.func.isRequired,
};