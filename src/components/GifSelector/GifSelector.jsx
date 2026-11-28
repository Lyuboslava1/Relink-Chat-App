import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { GIPHY_API_KEY, GIPHY_SEARCH_URL } from '../../common/constants';
import './GifSelector.css';

/**
 * Searches Giphy while the user types and reports the chosen GIF through `onSelect(url)`.
 *
 * @param {Object} props
 * @param {Function} props.onSelect - Called with the URL of the GIF that was clicked.
 */
export default function GifSelector({ onSelect }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [gifs, setGifs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const term = searchTerm.trim();

        if (!term) {
            setGifs([]);
            setError('');
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setLoading(true);
            setError('');
            try {
                const params = new URLSearchParams({
                    api_key: GIPHY_API_KEY,
                    q: term,
                    limit: 25,
                }).toString();
                const response = await fetch(`${GIPHY_SEARCH_URL}?${params}`);
                const data = await response.json();

                if (!response.ok || !Array.isArray(data.data)) {
                    throw new Error(data?.message || `Giphy error ${response.status}`);
                }
                if (!cancelled) setGifs(data.data);
            } catch (err) {
                console.error(`Error fetching GIFs: ${err}`);
                if (!cancelled) {
                    setGifs([]);
                    setError('Could not load GIFs. Check the Giphy API key.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [searchTerm]);

   
    const urlOf = (gif) => gif.images?.fixed_height?.url || gif.images?.original?.url;

    return (
        <div className="gif-selector-wrapper">
            <input
                type="text"
                placeholder="Search GIFs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="gif-search-input"
                autoFocus
                autoComplete="off"
            />

            {loading && <div className="gif-state">Searching...</div>}
            {error && <div className="gif-state">{error}</div>}
            {!loading && !error && searchTerm.trim() && gifs.length === 0 && (
                <div className="gif-state">No GIFs found</div>
            )}

            <div className="gif-results-grid">
                {gifs.map((gif) => (
                    <div
                        key={gif.id}
                        className="gif-item-container"
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelect(urlOf(gif))}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelect(urlOf(gif));
                            }
                        }}
                    >
                        <img
                            src={gif.images?.fixed_width_small?.url || urlOf(gif)}
                            alt={gif.title}
                            className="gif-thumbnail"
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}

GifSelector.propTypes = {
    onSelect: PropTypes.func.isRequired,
};
