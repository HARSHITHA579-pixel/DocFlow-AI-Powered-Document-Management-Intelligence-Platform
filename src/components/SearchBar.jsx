import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X, Loader2 } from 'lucide-react';
import { useDocs } from '../context/DocContext';

export default function SearchBar({
  placeholder = 'Search documents by filename...',
  initialQuery,
  onSearch = null,
  autoFocus = false
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const docContext = useDocs();

  const isControlled = Boolean(onSearch);
  const [localQuery, setLocalQuery] = useState(
    initialQuery !== undefined ? initialQuery : searchParams.get('q') || ''
  );

  const activeQuery = isControlled ? localQuery : docContext.searchQuery;

  useEffect(() => {
    if (initialQuery !== undefined) {
      setLocalQuery(initialQuery);
    }
  }, [initialQuery]);

  const handleChange = (e) => {
    const val = e.target.value;
    if (isControlled) {
      setLocalQuery(val);
      if (onSearch) onSearch(val);
    } else {
      docContext.setSearchQuery(val);
      if (location.pathname.startsWith('/file/')) {
        navigate('/dashboard');
      }
    }
  };

  const handleClear = () => {
    if (isControlled) {
      setLocalQuery('');
      if (onSearch) onSearch('');
    } else {
      docContext.clearSearch();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isControlled && onSearch) {
      onSearch(localQuery);
    } else {
      if (location.pathname.startsWith('/search')) {
        navigate(`/search?q=${encodeURIComponent(docContext.searchQuery.trim())}`);
      } else if (!location.pathname.startsWith('/dashboard') && !location.pathname.startsWith('/files')) {
        navigate('/dashboard');
      }
    }
  };

  const isSearching = !isControlled && docContext.isSearching;

  return (
    <form className="search-bar-container" onSubmit={handleSubmit}>
      <div className="search-input-wrapper">
        {isSearching ? (
          <Loader2 size={17} className="search-icon" style={{ animation: 'spin 0.8s linear infinite', color: '#818cf8' }} />
        ) : (
          <SearchIcon size={17} className="search-icon" />
        )}
        <input
          type="text"
          className="search-input"
          placeholder={placeholder}
          value={activeQuery}
          onChange={handleChange}
          autoFocus={autoFocus}
          aria-label="Search documents by filename"
        />
        {activeQuery && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={handleClear}
            title="Clear search input"
            aria-label="Clear search input"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </form>
  );
}
