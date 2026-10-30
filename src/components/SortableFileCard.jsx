import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import FileCard from './FileCard';

export default function SortableFileCard({
  file,
  viewMode = 'grid',
  isDragDisabled = false,
  onDelete,
  onToggleStar,
  onDownload
}) {
  const fileSortId = String(file.id || file.fileId || file.filePath);

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({
    id: fileSortId,
    disabled: isDragDisabled
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
    zIndex: isDragging ? 999 : 'auto',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sortable-card-wrapper ${isDragging ? 'is-dragging-placeholder' : ''}`}
      data-file-id={fileSortId}
    >
      <FileCard
        file={file}
        viewMode={viewMode}
        onDelete={onDelete}
        onToggleStar={onToggleStar}
        onDownload={onDownload}
        dragHandleRef={!isDragDisabled ? setActivatorNodeRef : null}
        dragHandleProps={!isDragDisabled ? { ...attributes, ...listeners } : null}
        isDragDisabled={isDragDisabled}
        isDragging={isDragging}
      />
    </div>
  );
}
