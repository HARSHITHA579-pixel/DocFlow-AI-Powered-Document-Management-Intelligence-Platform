import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { docService } from '../services/api';
import { useAuth } from './AuthContext';
import Toast from '../components/Toast';

const DocContext = createContext();

export function DocProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState({
    totalFiles: 0,
    usedFormatted: '0 MB',
    totalCapacityFormatted: '15 GB',
    usedPercentage: 0,
    aiSummariesCount: 0
  });
  const [loading, setLoading] = useState(true);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Light / Dark Theme State with LocalStorage Persistence
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('docflow_theme');
      return saved === 'light' || saved === 'dark' ? saved : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('docflow_theme', theme);
    } catch (e) {
      console.warn('LocalStorage not accessible', e);
    }

    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('theme-light');
      document.body.classList.add('theme-light');
      document.documentElement.classList.remove('theme-dark');
      document.body.classList.remove('theme-dark');
    } else {
      document.documentElement.classList.remove('theme-light');
      document.body.classList.remove('theme-light');
      document.documentElement.classList.add('theme-dark');
      document.body.classList.add('theme-dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // AI Chat Assistant State
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [activeAiDoc, setActiveAiDoc] = useState(null);
  const [chatHistory, setChatHistory] = useState({});
  const [activeSummaries, setActiveSummaries] = useState({});
  const [dismissedPrompts, setDismissedPrompts] = useState({});

  const toggleAiChat = useCallback(() => {
    setIsAiChatOpen((prev) => !prev);
  }, []);

  const openAiChat = useCallback((doc = null) => {
    if (doc) setActiveAiDoc(doc);
    setIsAiChatOpen(true);
  }, []);

  const closeAiChat = useCallback(() => {
    setIsAiChatOpen(false);
  }, []);

  const dismissPromptForDoc = useCallback((docId) => {
    if (!docId) return;
    setDismissedPrompts((prev) => ({ ...prev, [docId]: true }));
  }, []);

  const appendChatMessage = useCallback((docId, message) => {
    if (!docId) return;
    setChatHistory((prev) => {
      const docMessages = prev[docId] || [];
      return {
        ...prev,
        [docId]: [
          ...docMessages,
          {
            id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            timestamp: new Date(),
            ...message
          }
        ]
      };
    });
  }, []);

  const setDocSummary = useCallback((docId, summaryText) => {
    if (!docId) return;
    setActiveSummaries((prev) => ({ ...prev, [docId]: summaryText }));
  }, []);

  // Show auto-dismissing toast notification
  const showToast = useCallback((message, type = 'success', actionText = null, onAction = null) => {
    setToast({ message, type, actionText, onAction });
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const refreshData = useCallback(async () => {
    try {
      const [filesRes, statsRes] = await Promise.all([
        docService.getFiles(),
        docService.getStorageStats()
      ]);
      setFiles(filesRes.data);
      setStats(statsRes);
    } catch (err) {
      console.error('Error refreshing document data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshData();
    } else {
      setFiles([]);
      setLoading(false);
    }
  }, [isAuthenticated, refreshData]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('manual');

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setSearchResults(null);
    setIsSearching(false);
    setSearchError(null);
  }, []);

  // Debounced search query against real database when a text query is entered
  useEffect(() => {
    const trimmed = searchQuery.trim();

    if (!trimmed) {
      setSearchResults(null);
      setIsSearching(false);
      setSearchError(null);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await docService.searchFiles(trimmed, {
          filterType: typeFilter,
          category: categoryFilter,
          sortBy
        });
        setSearchResults(res.data);
      } catch (err) {
        console.error('Error in search:', err);
        setSearchError('Failed to search documents. Please try again.');
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [searchQuery, typeFilter, categoryFilter, sortBy]);

  // Compute displayedFiles based on active search, filters, and sorting mode
  const displayedFiles = React.useMemo(() => {
    let base = searchResults !== null ? [...searchResults] : [...files];

    if (searchResults === null) {
      if (typeFilter && typeFilter !== 'all') {
        base = base.filter((f) => {
          if (typeFilter === 'starred') return f.starred;
          if (typeFilter === 'documents' || typeFilter === 'docx') return f.type === 'docx' || f.type === 'doc';
          if (typeFilter === 'images' || typeFilter === 'image') return f.type === 'image';
          if (typeFilter === 'sheets' || typeFilter === 'spreadsheet') return f.type === 'spreadsheet';
          return f.type === typeFilter;
        });
      }

      if (categoryFilter && categoryFilter !== 'all') {
        base = base.filter((f) => f.category?.toLowerCase().includes(categoryFilter.toLowerCase()));
      }
    }

    if (sortBy === 'manual') {
      return base.sort((a, b) => {
        const rankA = a.sortOrder !== undefined && a.sortOrder !== null ? a.sortOrder : 999999;
        const rankB = b.sortOrder !== undefined && b.sortOrder !== null ? b.sortOrder : 999999;
        if (rankA !== rankB) return rankA - rankB;
        return new Date(b.uploadDate) - new Date(a.uploadDate);
      });
    }
    if (sortBy === 'newest' || sortBy === 'date-desc') {
      return base.sort((a, b) => new Date(b.uploadDate) - new Date(a.uploadDate));
    }
    if (sortBy === 'oldest' || sortBy === 'date-asc') {
      return base.sort((a, b) => new Date(a.uploadDate) - new Date(b.uploadDate));
    }
    if (sortBy === 'name-asc') {
      return base.sort((a, b) => a.fileName.localeCompare(b.fileName));
    }
    if (sortBy === 'name-desc') {
      return base.sort((a, b) => b.fileName.localeCompare(a.fileName));
    }
    if (sortBy === 'size-desc') {
      return base.sort((a, b) => (b.size || 0) - (a.size || 0));
    }
    if (sortBy === 'size-asc') {
      return base.sort((a, b) => (a.size || 0) - (b.size || 0));
    }
    return base;
  }, [files, searchResults, typeFilter, categoryFilter, sortBy]);

  const reorderFiles = useCallback(async (newOrderedFiles) => {
    const previousFiles = [...files];

    // Optimistically update file array with new sortOrder ranks
    const updatedFiles = newOrderedFiles.map((file, idx) => ({
      ...file,
      sortOrder: idx
    }));

    const getId = (f) => String(f.id || f.fileId || f.filePath);
    const updatedIds = new Set(updatedFiles.map(getId));
    const remainingFiles = files.filter((f) => !updatedIds.has(getId(f)));
    const mergedFiles = [...updatedFiles, ...remainingFiles];

    setFiles(mergedFiles);
    if (searchResults !== null) {
      setSearchResults(updatedFiles);
    }

    try {
      await docService.reorderFiles(mergedFiles);
      showToast('Document order saved', 'success');
      return true;
    } catch (err) {
      console.error('Failed to save document order:', err);
      setFiles(previousFiles);
      if (searchResults !== null) {
        setSearchResults(previousFiles);
      }
      showToast('Failed to save document order. Restored original order.', 'error');
      return false;
    }
  }, [files, searchResults, showToast]);

  const handleUpload = async (fileData, onProgress) => {
    const result = await docService.uploadFile(fileData, onProgress);
    await refreshData();
    showToast('File uploaded successfully!');
    return result;
  };

  const handleDelete = async (fileOrId) => {
    try {
      const result = await docService.deleteFile(fileOrId);
      const targetIdentifier = typeof fileOrId === 'object'
        ? (fileOrId.id || fileOrId.fileId || fileOrId.storage_path || fileOrId.filePath)
        : fileOrId;

      // Optimistically update file list immediately
      setFiles((prev) =>
        prev.filter((f) =>
          f.id !== targetIdentifier &&
          f.fileId !== targetIdentifier &&
          f.filePath !== targetIdentifier &&
          f.storage_path !== targetIdentifier &&
          f.rawFileName !== targetIdentifier
        )
      );

      setSearchResults((prev) =>
        prev
          ? prev.filter((f) =>
              f.id !== targetIdentifier &&
              f.fileId !== targetIdentifier &&
              f.filePath !== targetIdentifier &&
              f.storage_path !== targetIdentifier &&
              f.rawFileName !== targetIdentifier
            )
          : null
      );

      // Re-fetch files & refreshed storage stats
      await refreshData();
      showToast('File deleted successfully!', 'success');
      return result;
    } catch (err) {
      showToast(err.message || 'Failed to delete file', 'error');
      throw err;
    }
  };

  const handleToggleStar = async (fileId) => {
    const result = await docService.toggleStar(fileId);
    await refreshData();
    const isStarred = result.data?.starred;
    showToast(isStarred ? 'Added to Starred' : 'Removed from Starred');
    return result;
  };

  const handleRename = async (fileId, newName) => {
    try {
      const result = await docService.renameFile(fileId, newName);
      await refreshData();
      showToast(`Renamed to "${newName}"`);
      return result;
    } catch (err) {
      showToast(err.message || 'Rename failed', 'error');
      throw err;
    }
  };

  const handleCopy = async (fileId) => {
    try {
      const result = await docService.copyFile(fileId);
      await refreshData();
      showToast(`Copy created: ${result.data.fileName}`);
      return result;
    } catch (err) {
      showToast('Failed to create copy', 'error');
      throw err;
    }
  };

  const handleMove = async (fileId, newCategory) => {
    try {
      const result = await docService.moveFile(fileId, newCategory);
      await refreshData();
      showToast(`Moved to ${newCategory}`);
      return result;
    } catch (err) {
      showToast('Failed to move file', 'error');
      throw err;
    }
  };

  const handleMoveToTrash = async (fileId) => {
    try {
      await docService.moveToTrash(fileId);
      await refreshData();
      showToast('Moved to trash', 'info', 'Undo', async () => {
        await docService.restoreFromTrash(fileId);
        await refreshData();
        showToast('Restored from trash');
      });
    } catch (err) {
      showToast('Failed to move to trash', 'error');
    }
  };

  const handleHideSuggestion = async (fileId) => {
    try {
      await docService.hideSuggestion(fileId);
      await refreshData();
      showToast('Item removed from suggestions');
    } catch (err) {
      showToast('Failed to hide item', 'error');
    }
  };

  const handleShare = async (fileId, shareDetails) => {
    try {
      const result = await docService.shareFile(fileId, shareDetails);
      await refreshData();
      showToast(`Access granted to ${shareDetails.email}`);
      return result;
    } catch (err) {
      showToast('Sharing failed', 'error');
      throw err;
    }
  };

  const handleDownload = (file) => {
    const success = docService.downloadFileLocally(file);
    if (success) {
      showToast(`Download started: ${file.fileName}`);
    } else {
      showToast('Download started');
    }
  };

  const openUpload = () => setIsUploadOpen(true);
  const closeUpload = () => setIsUploadOpen(false);

  return (
    <DocContext.Provider
      value={{
        files,
        displayedFiles,
        searchQuery,
        setSearchQuery,
        searchResults,
        isSearching,
        searchError,
        typeFilter,
        setTypeFilter,
        categoryFilter,
        setCategoryFilter,
        sortBy,
        setSortBy,
        clearSearch,
        stats,
        loading,
        refreshData,
        uploadFile: handleUpload,
        deleteFile: handleDelete,
        toggleStar: handleToggleStar,
        renameFile: handleRename,
        copyFile: handleCopy,
        moveFile: handleMove,
        moveToTrash: handleMoveToTrash,
        hideSuggestion: handleHideSuggestion,
        shareFile: handleShare,
        downloadFile: handleDownload,
        reorderFiles,
        showToast,
        isUploadOpen,
        openUpload,
        closeUpload,
        theme,
        setTheme,
        toggleTheme,
        isAiChatOpen,
        setIsAiChatOpen,
        toggleAiChat,
        openAiChat,
        closeAiChat,
        activeAiDoc,
        setActiveAiDoc,
        chatHistory,
        setChatHistory,
        appendChatMessage,
        activeSummaries,
        setDocSummary,
        dismissedPrompts,
        dismissPromptForDoc
      }}
    >
      {children}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </DocContext.Provider>
  );
}

export function useDocs() {
  const context = useContext(DocContext);
  if (!context) {
    throw new Error('useDocs must be used within a DocProvider');
  }
  return context;
}
