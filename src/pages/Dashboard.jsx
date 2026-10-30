import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Upload,
  HardDrive,
  Sparkles,
  FolderKanban,
  TrendingUp,
  Folder,
  FileBox,
  FileQuestion,
  ArrowUpDown,
  X,
  Loader2,
  GripVertical
} from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy
} from '@dnd-kit/sortable';
import { useDocs } from '../context/DocContext';
import { docService } from '../services/api';
import FileCard from '../components/FileCard';
import SortableFileCard from '../components/SortableFileCard';
import UploadFile from '../components/UploadFile';

// Consistent ID helper
const getDocId = (f) => String(f.id || f.fileId || f.filePath);

export default function Dashboard() {
  const {
    files,
    displayedFiles,
    searchQuery,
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
    deleteFile,
    toggleStar,
    refreshData,
    reorderFiles
  } = useDocs();

  const [activeDragFile, setActiveDragFile] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const isManualSort = sortBy === 'manual';
  const isDragDisabled = !isManualSort || Boolean(searchQuery.trim());

  const handleDragStart = (event) => {
    const { active } = event;
    const found = displayedFiles.find(
      (f) => getDocId(f) === String(active.id)
    );
    setActiveDragFile(found || null);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    setActiveDragFile(null);

    if (!over || active.id === over.id) return;

    const oldIndex = displayedFiles.findIndex(
      (f) => getDocId(f) === String(active.id)
    );
    const newIndex = displayedFiles.findIndex(
      (f) => getDocId(f) === String(over.id)
    );

    if (oldIndex !== -1 && newIndex !== -1) {
      const reordered = arrayMove(displayedFiles, oldIndex, newIndex);
      await reorderFiles(reordered);
    }
  };

  const handleDragCancel = () => {
    setActiveDragFile(null);
  };

  const handleDelete = async (fileOrId) => {
    await deleteFile(fileOrId);
  };

  const handleToggleStar = async (fileId) => {
    await toggleStar(fileId);
  };

  const handleDownload = async (file) => {
    await docService.downloadFileLocally(file);
  };

  const folders = [
    { name: 'Finance', label: 'Finance & Invoices', count: files.filter((f) => f.category === 'Finance').length, color: '#38bdf8' },
    { name: 'Engineering', label: 'Engineering Specs', count: files.filter((f) => f.category === 'Engineering').length, color: '#818cf8' },
    { name: 'AI & Research', label: 'AI & Research', count: files.filter((f) => f.category === 'AI & Research').length, color: '#c084fc' },
    { name: 'HR & Legal', label: 'HR & Policies', count: files.filter((f) => f.category === 'HR & Legal').length, color: '#34d399' },
    { name: 'Product', label: 'Product Roadmaps', count: files.filter((f) => f.category === 'Product').length, color: '#fbbf24' }
  ];

  const filterTabs = [
    { key: 'all', label: 'All Files' },
    { key: 'pdf', label: 'PDFs' },
    { key: 'docx', label: 'Documents' },
    { key: 'image', label: 'Images' },
    { key: 'spreadsheet', label: 'Sheets' },
    { key: 'code', label: 'Code/JSON' }
  ];

  const handleFolderClick = (folderName) => {
    if (categoryFilter.toLowerCase() === folderName.toLowerCase()) {
      setCategoryFilter('all');
    } else {
      setCategoryFilter(folderName);
    }
  };

  return (
    <div className="page-wrapper fade-in">
      {/* Top Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: '700', color: 'var(--text-main)', marginBottom: '0.35rem', letterSpacing: '-0.02em' }}>
          DocFlow
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Intelligent Cloud Document Management & Workspace
        </p>
      </div>

      {/* Hero Banner */}
      <section className="dashboard-hero" style={{ marginBottom: '2rem' }}>
        <div className="dashboard-hero-content">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(99, 102, 241, 0.2)', padding: '4px 10px', borderRadius: '999px', fontSize: '0.78rem', color: '#a5b4fc', fontWeight: '600', marginBottom: '0.75rem' }}>
            <Sparkles size={13} />
            <span>DocFlow Cloud Workspace</span>
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: '700', color: '#ffffff', marginBottom: '0.5rem' }}>
            Upload & Manage Your Enterprise Documents
          </h2>
          <p className="dashboard-hero-subtitle">
            Securely store, organize, and access all your enterprise documents in one place with DocFlow cloud storage.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1rem' }}>
            <Link to="/files" className="btn btn-secondary">
              <FolderKanban size={17} />
              <span>Browse All Files</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Upload File Component Section */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div className="section-header" style={{ marginBottom: '1rem' }}>
          <h2 className="section-title" style={{ fontSize: '1.25rem', fontWeight: '600' }}>
            <Upload size={20} color="#818cf8" />
            <span>Upload Document</span>
          </h2>
        </div>
        <UploadFile onUploadSuccess={() => refreshData()} />
      </section>

      {/* Stats Grid */}
      <section className="stats-grid" style={{ marginBottom: '2.5rem' }}>
        <div className="stat-card">
          <div className="stat-icon-wrap" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
            <FileText size={24} />
          </div>
          <div>
            <div className="stat-val">{stats.totalFiles}</div>
            <div className="stat-lbl">Stored Documents</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrap" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }}>
            <HardDrive size={24} />
          </div>
          <div>
            <div className="stat-val">{stats.usedFormatted}</div>
            <div className="stat-lbl">Storage of {stats.totalCapacityFormatted}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrap" style={{ background: 'rgba(192, 132, 252, 0.15)', color: '#c084fc' }}>
            <FolderKanban size={24} />
          </div>
          <div>
            <div className="stat-val">{folders.filter((f) => f.count > 0).length}</div>
            <div className="stat-lbl">Active Folders</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrap" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
            <TrendingUp size={24} />
          </div>
          <div>
            <div className="stat-val">100%</div>
            <div className="stat-lbl">Storage Health</div>
          </div>
        </div>
      </section>

      {/* Quick Folders */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div className="section-header">
          <h2 className="section-title">
            <Folder size={20} color="#818cf8" />
            <span>Document Categories</span>
          </h2>
          {categoryFilter !== 'all' && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setCategoryFilter('all')}
              style={{ fontSize: '0.8rem', color: '#818cf8', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <span>Reset category filter</span>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="folder-grid">
          {folders.map((folder, index) => {
            const isSelected = categoryFilter.toLowerCase() === folder.name.toLowerCase();
            return (
              <div
                key={index}
                className={`folder-card ${isSelected ? 'active-folder' : ''}`}
                style={isSelected ? { borderColor: folder.color, boxShadow: `0 0 12px ${folder.color}33`, cursor: 'pointer' } : { cursor: 'pointer' }}
                onClick={() => handleFolderClick(folder.name)}
                title={`Filter by ${folder.label}`}
              >
                <Folder size={24} color={folder.color} fill={folder.color} fillOpacity={0.2} />
                <div>
                  <div className="folder-name">{folder.label}</div>
                  <div className="folder-count">{folder.count} files</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* My Files Section */}
      <section>
        <div className="section-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileBox size={20} color="#818cf8" />
              <span>
                {searchQuery.trim()
                  ? `Search Results for "${searchQuery.trim()}"`
                  : categoryFilter !== 'all'
                    ? `${categoryFilter} Documents`
                    : 'My Files'}
              </span>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                ({displayedFiles.length})
              </span>
            </h2>
          </div>
        </div>

        {/* Filter Pills and Sort Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', maxWidth: '100%' }}>
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                className={`filter-tab ${typeFilter === tab.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(tab.key)}
                style={{ padding: '4px 12px', fontSize: '0.8rem', color: '#ffffff' }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <ArrowUpDown size={13} />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="sort-select"
              style={{ fontSize: '0.82rem', padding: '4px 8px' }}
            >
              <option value="manual">Manual Order</option>
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>

            {isManualSort && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '0.75rem',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: isDragDisabled ? 'rgba(148, 163, 184, 0.1)' : 'rgba(99, 102, 241, 0.15)',
                  color: isDragDisabled ? 'var(--text-muted)' : '#a5b4fc',
                  border: isDragDisabled ? '1px solid transparent' : '1px solid rgba(99, 102, 241, 0.3)'
                }}
                title={isDragDisabled ? 'Drag-and-drop reordering is paused while filters or search are active' : 'Drag file cards by their grip icon to arrange in any order'}
              >
                <GripVertical size={12} />
                <span>{isDragDisabled ? 'Filters Active' : 'Drag to Reorder'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Search States & Files Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
            Loading documents...
          </div>
        ) : isSearching ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <Loader2 size={18} style={{ animation: 'spin 0.8s linear infinite', color: '#818cf8' }} />
            <span>Searching documents...</span>
          </div>
        ) : searchError ? (
          <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', borderColor: 'rgba(239, 68, 68, 0.25)' }}>
            <p style={{ color: '#f87171', marginBottom: '0.75rem' }}>{searchError}</p>
            <button className="btn btn-secondary btn-sm" onClick={clearSearch}>
              Reset search
            </button>
          </div>
        ) : searchResults !== null && searchResults.length === 0 ? (
          <div className="glass-card" style={{ padding: '3.5rem 2rem', textAlign: 'center', borderRadius: '12px' }}>
            <FileQuestion size={40} color="#818cf8" style={{ marginBottom: '1rem', opacity: 0.8 }} />
            <h3 style={{ marginBottom: '0.5rem', fontSize: '1.2rem', color: 'var(--text-main)' }}>
              No files found matching your search.
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '420px', margin: '0 auto 1.5rem auto', lineHeight: '1.5' }}>
              We could not find any documents matching {searchQuery ? `"${searchQuery}"` : 'the selected filters'}. Try searching for a different keyword or reset filters.
            </p>
            <button className="btn btn-secondary btn-sm" onClick={clearSearch}>
              Clear Search
            </button>
          </div>
        ) : files.length === 0 ? (
          <div className="glass-card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>No documents uploaded yet.</p>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-subtle)' }}>
              Use the upload box above to add your first document.
            </p>
          </div>
        ) : displayedFiles.length === 0 ? (
          <div className="glass-card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>No documents found matching this filter.</p>
            <button className="btn btn-secondary btn-sm" onClick={clearSearch}>
              View all documents
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext
              items={displayedFiles.slice(0, 12).map(getDocId)}
              strategy={rectSortingStrategy}
            >
              <div className="file-card-grid">
                {displayedFiles.slice(0, 12).map((file) => (
                  <SortableFileCard
                    key={getDocId(file)}
                    file={file}
                    viewMode="grid"
                    isDragDisabled={isDragDisabled}
                    onDelete={handleDelete}
                    onToggleStar={handleToggleStar}
                    onDownload={handleDownload}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
              {activeDragFile ? (
                <div className="drag-overlay-card">
                  <FileCard
                    file={activeDragFile}
                    viewMode="grid"
                    isDragging
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </section>
    </div>
  );
}
