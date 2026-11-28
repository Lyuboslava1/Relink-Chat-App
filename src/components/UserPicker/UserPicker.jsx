import { useContext, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { searchUsers, searchUsersByEmail } from '../../services/users.service';
import { AppContext } from '../../state/app.context';
import { defaultPhotoUrl } from '../../common/constants';
import '../SearchUser/SearchUser.css';
import './UserPicker.css';

const PLACEHOLDERS = {
    username: 'Find a user...',
    email: 'Find by email...',
};

const MAX_RESULTS = 4;

export default function UserPicker({ selected, onChange }) {
    const { userData } = useContext(AppContext);
    const [searchType, setSearchType] = useState('username');
    const [term, setTerm] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);

   
    const selectedNames = selected.map((u) => u.username);

    useEffect(() => {
        const q = term.trim().toLowerCase();
        if (!q) {
            setResults([]);
            setOpen(false);
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                const users = searchType === 'email'
                    ? await searchUsersByEmail(q)
                    : await searchUsers(q);

                const list = (Array.isArray(users) ? users : [])
                    .filter((u) => u?.username)
                    .filter((u) => u.username !== userData?.username)
                    .filter((u) => !selectedNames.includes(u.username))
                    .slice(0, MAX_RESULTS)
                    .map((u) => ({
                        username: u.username,
                        email: u.email,
                        photoURL: u.photoURL || defaultPhotoUrl,
                    }));

                if (!cancelled) {
                    setResults(list);
                    setOpen(true);
                }
            } catch (error) {
                console.error('User search failed:', error);
                if (!cancelled) setResults([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [term, searchType, userData?.username, selected]);

    const add = (user) => {
        onChange([...selected, { username: user.username, photoURL: user.photoURL }]);
        setTerm('');
        setOpen(false);
    };

    const remove = (username) => onChange(selected.filter((u) => u.username !== username));

    return (
        <div className="user-picker">
            <div className="search-form">
                <select
                    value={searchType}
                    onChange={(e) => setSearchType(e.target.value)}
                    className="search-select"
                    aria-label="Search by"
                >
                    <option value="username">User</option>
                    <option value="email">Email</option>
                </select>
                <div className="search-input-wrapper">
                    <svg className="search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z" />
                    </svg>
                    <input
                        type="text"
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        onFocus={() => term.trim() && setOpen(true)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                if (results[0]) add(results[0]);
                            }
                        }}
                        placeholder={PLACEHOLDERS[searchType]}
                        aria-label="Find a user"
                        className="search-input"
                        autoComplete="off"
                    />
                </div>
            </div>

            {open && (
                <div className="search-dropdown">
                    {results.length > 0 ? (
                        <div className="search-results-list">
                            {results.map((user) => (
                                <button
                                    key={user.username}
                                    type="button"
                                    className="search-result-item"
                                    onClick={() => add(user)}
                                >
                                    <span className="search-user-info">
                                        <img src={user.photoURL} alt="" className="search-user-avatar" />
                                        <span className="search-username">
                                            {searchType === 'email' && user.email ? user.email : user.username}
                                        </span>
                                    </span>
                                    <span className="search-chat-btn">Add</span>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="search-empty">{loading ? 'Searching...' : 'No users found'}</div>
                    )}
                </div>
            )}

            {selected.length > 0 && (
                <div className="user-picker-chips">
                    {selected.map((u) => (
                        <span key={u.username} className="user-picker-chip">
                            <img src={u.photoURL || defaultPhotoUrl} alt="" />
                            {u.username}
                            <button type="button" onClick={() => remove(u.username)} aria-label={`Remove ${u.username}`}>
                                &times;
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

UserPicker.propTypes = {
    selected: PropTypes.arrayOf(
        PropTypes.shape({
            username: PropTypes.string.isRequired,
            photoURL: PropTypes.string,
        })
    ).isRequired,
    onChange: PropTypes.func.isRequired,
};