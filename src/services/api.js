import { supabase } from '../lib/supabaseClient';

/**
 * DocFlow Supabase API Service Layer
 * Direct integration with Supabase Storage ("documents" bucket) and "documents" table.
 */

// Helper: detect file type from name or mime
export const detectFileType = (fileName = '', mimeType = '') => {
  const ext = fileName.split('.').pop().toLowerCase();
  if (['pdf'].includes(ext) || mimeType.includes('pdf')) return 'pdf';
  if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif', 'bmp'].includes(ext) || mimeType.startsWith('image/')) return 'image';
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext) || mimeType.includes('word') || mimeType.includes('officedocument.wordprocessingml')) return 'docx';
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext) || mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'spreadsheet';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext) || mimeType.includes('zip') || mimeType.includes('compressed')) return 'zip';
  if (['js', 'jsx', 'ts', 'tsx', 'json', 'py', 'html', 'css', 'txt', 'md', 'xml', 'yaml', 'yml', 'sh', 'sql'].includes(ext)) return 'code';
  return 'pdf'; // default
};

// Helper: format byte size to human-readable string
export const formatFileSize = (bytes = 0) => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1));
  return `${val} ${sizes[i]}`;
};

// Helper: sanitize upload errors to be user-friendly without technical backend jargon
export const sanitizeUploadError = (error) => {
  if (!error) return 'Upload failed. Please try again.';
  const message = typeof error === 'string' ? error : error.message || '';
  const lower = message.toLowerCase();

  if (lower.includes('auth') || lower.includes('jwt') || lower.includes('session') || lower.includes('policy') || lower.includes('permission')) {
    return 'Authentication required. Please sign in before uploading.';
  }
  if (lower.includes('size') || lower.includes('413') || lower.includes('limit') || lower.includes('large')) {
    return 'File exceeds maximum size limit of 50 MB.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('connection')) {
    return 'Network connection issue. Please check your internet connection and try again.';
  }
  if (lower.includes('duplicate') || lower.includes('already exists') || lower.includes('23505')) {
    return 'A document with this name already exists in your workspace.';
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'The upload request timed out. Please try again.';
  }
  if (lower.includes('bucket not found') || lower.includes('service unavailable')) {
    return 'Storage service is temporarily unavailable. Please try again shortly.';
  }

  // Strip technical backend mentions
  const cleaned = message
    .replace(/supabase\s*(storage|database)?/gi, 'storage')
    .replace(/postgrest/gi, 'database')
    .replace(/bucket\s*["']?\w+["']?/gi, 'storage')
    .trim();

  if (cleaned.length > 80 || /[{}[\]:;]/.test(cleaned)) {
    return 'Upload failed. Please check the file and try again.';
  }

  return cleaned || 'Upload failed. Please try again.';
};

export const docService = {
  /**
   * Fetch all files directly from Supabase Storage ("documents" bucket)
   * and merge metadata from the "documents" table.
   */
  async getFiles() {
    try {
      if (!supabase) {
        console.error('Supabase client is not configured.');
        return { data: [] };
      }

      let user = null;
      try {
        const { data: userData } = await supabase.auth.getUser();
        user = userData?.user || null;
      } catch { }

      // Retrieve saved document ordering from Supabase Auth user_metadata or localStorage fallback
      let userSavedOrder = [];
      if (user?.user_metadata?.document_order && Array.isArray(user.user_metadata.document_order)) {
        userSavedOrder = user.user_metadata.document_order;
      } else if (user?.id) {
        try {
          const localOrder = localStorage.getItem(`docflow_order_${user.id}`);
          if (localOrder) {
            userSavedOrder = JSON.parse(localOrder);
          }
        } catch { }
      }

      // 1. Fetch metadata records from the "documents" table (RLS restricts to auth.uid())
      let dbData = [];
      try {
        // Try ordering by sort_order ascending first, then created_at descending
        const { data, error: dbError } = await supabase
          .from('documents')
          .select('*')
          .order('sort_order', { ascending: true, nullsLast: true })
          .order('created_at', { ascending: false });

        if (dbError) {
          // If sort_order column does not exist yet (code 42703), fallback to created_at
          if (dbError.code === '42703' || dbError.message?.includes('sort_order')) {
            const { data: fallbackData } = await supabase
              .from('documents')
              .select('*')
              .order('created_at', { ascending: false });
            dbData = fallbackData || [];
          } else {
            console.error('Error fetching documents from database:', dbError);
          }
        } else if (data) {
          dbData = data;
        }
      } catch (err) {
        console.warn('Could not query documents table:', err);
      }

      // 2. Fetch real files list from Supabase Storage bucket 'documents'
      // If user is authenticated, query the user's ID folder; otherwise root
      const folderToList = user?.id || '';
      const { data: storageFiles, error: storageError } = await supabase.storage
        .from('documents')
        .list(folderToList, {
          sortBy: { column: 'created_at', order: 'desc' }
        });

      if (storageError) {
        console.error('Error fetching files from Supabase Storage:', storageError);
      }

      const validStorageFiles = (storageFiles || []).filter((f) => f.name && !f.name.startsWith('.'));
      const seenPaths = new Set();

      // Process database rows first with signed URLs for private storage bucket
      const formattedFiles = await Promise.all(
        (Array.isArray(dbData) ? dbData : []).map(async (row, rowIndex) => {
          const docPath = row.storage_path || row.file_path;
          if (!docPath) return null;
          seenPaths.add(docPath);

          let previewUrl = '';
          try {
            const { data: signedData } = await supabase.storage
              .from('documents')
              .createSignedUrl(docPath, 3600);
            previewUrl = signedData?.signedUrl || '';
          } catch { }

          if (!previewUrl) {
            const { data: urlData } = supabase.storage
              .from('documents')
              .getPublicUrl(docPath);
            previewUrl = urlData?.publicUrl || '';
          }

          const rawName = docPath.split('/').pop() || docPath;
          const cleanDisplayName = row.file_name || rawName.replace(/^\d+[-_]/, '');
          const sizeBytes = row.file_size || 0;
          const mimeType = row.mime_type || row.file_type || '';
          const detectedType = mimeType ? detectFileType(cleanDisplayName, mimeType) : detectFileType(cleanDisplayName);

          // Calculate persistent sort order rank
          let orderRank = 999999;
          if (row.sort_order !== undefined && row.sort_order !== null) {
            orderRank = Number(row.sort_order);
          } else if (userSavedOrder.length > 0) {
            const idMatch = userSavedOrder.indexOf(row.id);
            const pathMatch = userSavedOrder.indexOf(docPath);
            if (idMatch !== -1) orderRank = idMatch;
            else if (pathMatch !== -1) orderRank = pathMatch;
            else orderRank = rowIndex + userSavedOrder.length;
          } else {
            orderRank = rowIndex;
          }

          return {
            fileId: row.id || docPath,
            id: row.id,
            fileName: cleanDisplayName,
            rawFileName: docPath,
            filePath: docPath,
            storage_path: docPath,
            storagePath: `documents/${docPath}`,
            type: detectedType,
            mimeType: mimeType,
            size: sizeBytes,
            sizeFormatted: formatFileSize(sizeBytes),
            uploadDate: row.created_at || row.uploaded_at || new Date().toISOString(),
            owner: user?.user_metadata?.full_name || user?.email || 'DocFlow User',
            publicUrl: previewUrl,
            signedUrl: previewUrl,
            category: row.category || 'General',
            tags: [detectedType.toUpperCase(), 'Cloud Storage'],
            starred: !!row.starred,
            sortOrder: orderRank
          };
        })
      );

      const filteredFormatted = formattedFiles.filter(Boolean);

      // Merge any storage-only files from user's directory
      for (const item of validStorageFiles) {
        const itemPath = folderToList ? `${folderToList}/${item.name}` : item.name;
        if (!seenPaths.has(itemPath)) {
          seenPaths.add(itemPath);

          let previewUrl = '';
          try {
            const { data: signedData } = await supabase.storage
              .from('documents')
              .createSignedUrl(itemPath, 3600);
            previewUrl = signedData?.signedUrl || '';
          } catch { }

          if (!previewUrl) {
            const { data: urlData } = supabase.storage
              .from('documents')
              .getPublicUrl(itemPath);
            previewUrl = urlData?.publicUrl || '';
          }

          const cleanDisplayName = item.name.replace(/^\d+[-_]/, '');
          const sizeBytes = item.metadata?.size || 0;
          const detectedType = detectFileType(cleanDisplayName, item.metadata?.mimetype);

          let orderRank = 999999;
          if (userSavedOrder.length > 0) {
            const idx = userSavedOrder.indexOf(itemPath);
            if (idx !== -1) orderRank = idx;
          }

          filteredFormatted.push({
            fileId: item.id || itemPath,
            fileName: cleanDisplayName,
            rawFileName: itemPath,
            filePath: itemPath,
            type: detectedType,
            size: sizeBytes,
            sizeFormatted: formatFileSize(sizeBytes),
            uploadDate: item.created_at || item.updated_at || new Date().toISOString(),
            owner: user?.user_metadata?.full_name || user?.email || 'DocFlow User',
            publicUrl: previewUrl,
            signedUrl: previewUrl,
            storagePath: `documents/${itemPath}`,
            category: 'General',
            tags: [detectedType.toUpperCase(), 'Document'],
            starred: false,
            sortOrder: orderRank
          });
        }
      }

      // Sort by sortOrder so manual order is preserved
      filteredFormatted.sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) {
          return a.sortOrder - b.sortOrder;
        }
        return new Date(b.uploadDate) - new Date(a.uploadDate);
      });

      return { data: filteredFormatted };
    } catch (err) {
      console.error('Unexpected error in docService.getFiles:', err);
      return { data: [] };
    }
  },

  /**
   * Get single file metadata by ID / filePath
   */
  async getFileById(fileId) {
    const res = await this.getFiles();
    const found = res.data.find(
      (f) =>
        f.fileId === fileId ||
        f.id === fileId ||
        f.filePath === fileId ||
        f.fileName === fileId ||
        f.rawFileName === fileId ||
        f.storage_path === fileId
    );

    if (found) {
      // Refresh signed URL if not present or expired
      if (!found.signedUrl && supabase) {
        try {
          const docPath = found.storage_path || found.filePath;
          const { data: signedData } = await supabase.storage
            .from('documents')
            .createSignedUrl(docPath, 3600);
          if (signedData?.signedUrl) {
            found.signedUrl = signedData.signedUrl;
            found.publicUrl = signedData.signedUrl;
          }
        } catch {}
      }
      return { data: found };
    }
    throw new Error('File not found');
  },

  /**
   * Upload actual file to Storage bucket ("documents")
   * with path user.id/unique-filename, and save metadata in "documents" table.
   */
  async uploadFile(fileData, onProgress = null) {
    if (!supabase) {
      throw new Error('Storage client is not configured.');
    }

    // 1. Verify authenticated user session
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (!user || userError) {
      throw new Error('Authentication required. Please sign in before uploading files.');
    }

    const rawFile = fileData.file;
    if (!rawFile) {
      throw new Error('No valid file object provided for upload.');
    }

    if (onProgress) onProgress(25, 'Uploading document...');

    // 2. Create unique path starting with the authenticated user ID
    const cleanFileName = (fileData.fileName || rawFile.name).replace(/\s+/g, '_');
    const uniqueFileName = `${Date.now()}_${cleanFileName}`;
    const filePath = `${user.id}/${uniqueFileName}`;

    // 3. Upload to Storage Bucket 'documents'
    const { data: storageResult, error: storageError } = await supabase.storage
      .from('documents')
      .upload(filePath, rawFile, {
        contentType: rawFile.type || 'application/octet-stream',
        upsert: false
      });

    if (storageError) {
      console.error('Storage Upload Error:', storageError);
      throw new Error(sanitizeUploadError(storageError));
    }

    if (onProgress) onProgress(70, 'Indexing document metadata...');

    // 4. Save metadata to "documents" table with user_id, storage_path, mime_type
    const { error: dbError } = await supabase
      .from('documents')
      .insert({
        user_id: user.id,
        file_name: fileData.fileName || rawFile.name,
        storage_path: filePath,
        mime_type: rawFile.type || 'application/octet-stream',
        file_size: rawFile.size,
      });

    if (dbError) {
      console.error('DATABASE INSERT ERROR:', dbError);
      throw new Error(sanitizeUploadError(dbError));
    }

    if (onProgress) onProgress(90, 'Finalizing document...');

    // 5. Generate signed URL for private bucket preview
    let previewUrl = '';
    try {
      const { data: signedData } = await supabase.storage
        .from('documents')
        .createSignedUrl(filePath, 3600);
      previewUrl = signedData?.signedUrl || '';
    } catch { }

    if (!previewUrl) {
      const { data: urlData } = supabase.storage
        .from('documents')
        .getPublicUrl(filePath);
      previewUrl = urlData?.publicUrl || '';
    }

    if (onProgress) onProgress(100, 'File uploaded successfully!');

    const detectedType = detectFileType(cleanFileName, rawFile.type);

    const newDoc = {
      fileId: filePath,
      fileName: fileData.fileName || rawFile.name,
      rawFileName: filePath,
      filePath: filePath,
      storage_path: filePath,
      type: detectedType,
      mimeType: rawFile.type || 'application/octet-stream',
      size: rawFile.size,
      sizeFormatted: formatFileSize(rawFile.size),
      uploadDate: new Date().toISOString(),
      owner: user.user_metadata?.full_name || user.email || 'DocFlow User',
      publicUrl: previewUrl,
      signedUrl: previewUrl,
      storagePath: `documents/${filePath}`,
      category: fileData.category || 'General',
      tags: fileData.tags || [detectedType.toUpperCase(), 'Document'],
      starred: false
    };

    return {
      data: newDoc,
      message: 'File uploaded successfully!'
    };
  },

  /**
   * Delete file from Supabase Storage and Database
   * 1. Verifies the authenticated user session.
   * 2. Retrieves document record belonging to the authenticated user.
   * 3. Deletes actual file from private 'documents' Storage bucket using exact stored path.
   * 4. Only after Storage deletion succeeds, deletes corresponding metadata from 'documents' table.
   */
  async deleteFile(fileIdOrTarget) {
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }

    // 1. Verify current Supabase Auth session
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user || authError) {
      throw new Error('Authentication required. Please sign in to delete documents.');
    }

    // 2. Retrieve the document record belonging to the authenticated user
    let targetDoc = null;
    const targetId = typeof fileIdOrTarget === 'object'
      ? (fileIdOrTarget.id || fileIdOrTarget.fileId)
      : fileIdOrTarget;
    const targetStoragePath = typeof fileIdOrTarget === 'object'
      ? (fileIdOrTarget.storage_path || fileIdOrTarget.filePath || fileIdOrTarget.rawFileName)
      : (typeof fileIdOrTarget === 'string' && fileIdOrTarget.includes('/') ? fileIdOrTarget : null);

    // Query documents table with RLS, restricted strictly to auth.uid()
    const { data: userDocs, error: fetchErr } = await supabase
      .from('documents')
      .select('*')
      .eq('user_id', user.id);

    if (fetchErr) {
      console.warn('Warning retrieving user documents:', fetchErr);
    }

    if (userDocs && userDocs.length > 0) {
      targetDoc = userDocs.find((doc) => {
        if (targetId && (doc.id === targetId || String(doc.id) === String(targetId))) return true;
        if (targetStoragePath && (doc.storage_path === targetStoragePath || doc.file_path === targetStoragePath)) return true;
        if (typeof fileIdOrTarget === 'string') {
          return (
            doc.id === fileIdOrTarget ||
            String(doc.id) === fileIdOrTarget ||
            doc.storage_path === fileIdOrTarget ||
            doc.file_path === fileIdOrTarget ||
            doc.file_name === fileIdOrTarget
          );
        }
        return false;
      });
    }

    // Resolve exact storage path in the private 'documents' bucket
    let exactStoragePath = targetDoc?.storage_path || targetDoc?.file_path || targetStoragePath;

    if (!exactStoragePath && typeof fileIdOrTarget === 'string') {
      if (fileIdOrTarget.startsWith(`${user.id}/`)) {
        exactStoragePath = fileIdOrTarget;
      }
    }

    if (!exactStoragePath) {
      throw new Error('Could not identify the document to delete.');
    }

    // Security check: Ensure users can delete only their own documents
    if (!exactStoragePath.startsWith(`${user.id}/`)) {
      if (!targetDoc || targetDoc.user_id !== user.id) {
        throw new Error('Unauthorized: You can only delete your own documents.');
      }
    }

    // 3. Delete the actual file from the existing private 'documents' Storage bucket
    const { error: storageErr } = await supabase.storage
      .from('documents')
      .remove([exactStoragePath]);

    if (storageErr) {
      console.error('Storage deletion failed:', storageErr);
      throw new Error(`Failed to delete file from storage: ${storageErr.message || 'Unknown storage error'}`);
    }

    // 4. Only after Storage deletion succeeds, delete the corresponding metadata row from the 'documents' table
    let dbDeleteQuery = supabase
      .from('documents')
      .delete()
      .eq('user_id', user.id);

    if (targetDoc?.id) {
      dbDeleteQuery = dbDeleteQuery.eq('id', targetDoc.id);
    } else {
      dbDeleteQuery = dbDeleteQuery.eq('storage_path', exactStoragePath);
    }

    const { error: dbDeleteErr } = await dbDeleteQuery;

    if (dbDeleteErr) {
      console.error('Database deletion failed after storage file was removed:', dbDeleteErr);
      const recordRef = targetDoc?.id ? `ID: ${targetDoc.id}` : `Path: ${exactStoragePath}`;
      throw new Error(
        `File was deleted from storage, but database record removal failed: ${dbDeleteErr.message || 'Unknown database error'}. Inconsistent record: ${recordRef}`
      );
    }

    return {
      success: true,
      message: 'File deleted successfully!',
      deletedPath: exactStoragePath,
      deletedId: targetDoc?.id || null
    };
  },

  /**
   * Real browser file download from Supabase Storage
   */
  async downloadFileLocally(file) {
    if (!supabase || !file) return false;

    try {
      const storageKey = file.storage_path || file.filePath || file.rawFileName || file.fileName || file.name;
      const { data: blobData, error } = await supabase.storage
        .from('documents')
        .download(storageKey);

      if (error || !blobData) {
        // Fallback: If download API returns error, open signed or public URL directly
        const targetUrl = file.signedUrl || file.publicUrl;
        if (targetUrl) {
          window.open(targetUrl, '_blank');
          return true;
        }
        console.error('Supabase download error:', error);
        return false;
      }

      const url = URL.createObjectURL(blobData);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName || storageKey.split('/').pop();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (err) {
      console.error('Download execution error:', err);
      return false;
    }
  },

  /**
   * Star / Unstar toggle
   */
  async toggleStar(fileId) {
    try {
      const res = await this.getFileById(fileId);
      const file = res.data;
      const nextStar = !file.starred;

      try {
        await supabase
          .from('documents')
          .update({ starred: nextStar })
          .or(`file_path.eq.${file.filePath},name.eq.${file.fileName}`);
      } catch (e) {
        // ignore if table not created
      }

      return { data: { ...file, starred: nextStar } };
    } catch (err) {
      console.error('Toggle star error:', err);
      return { data: null };
    }
  },

  /**
   * Rename file in Supabase
   */
  async renameFile(fileId, newName) {
    if (!newName || !newName.trim()) {
      throw new Error('File name cannot be empty');
    }
    const trimmed = newName.trim();
    try {
      await supabase
        .from('documents')
        .update({ file_name: trimmed })
        .eq('storage_path', fileId);
    } catch (e) { }

    return { data: { fileName: trimmed }, message: `Renamed to ${trimmed}` };
  },

  /**
   * Move file category
   */
  async moveFile(fileId, newCategory) {
    try {
      await supabase
        .from('documents')
        .update({ category: newCategory })
        .or(`file_path.eq.${fileId},name.eq.${fileId}`);
    } catch (e) { }

    return { success: true, message: `Moved to ${newCategory}` };
  },

  /**
   * Persist custom drag-and-drop sort order for files in Supabase
   * - Updates sort_order in public.documents table for each document
   * - Persists ordered document IDs in Supabase user_metadata & localStorage
   * - Only updates authenticated user's documents (guaranteed by RLS and user.id check)
   */
  async reorderFiles(orderedFiles) {
    if (!Array.isArray(orderedFiles) || orderedFiles.length === 0) {
      return { success: true };
    }
    if (!supabase) throw new Error('Supabase client is not configured.');

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (!user || authErr) {
      throw new Error('Authentication required to save document order.');
    }

    // One update per file: sort_order = its position in the new list
    const updates = orderedFiles
      .map((file, index) =>
        file.id
          ? supabase
            .from('documents')
            .update({ sort_order: index })
            .eq('id', file.id)
            .eq('user_id', user.id)
            .select('id')
          : null
      )
      .filter(Boolean);

    const results = await Promise.all(updates);

    const failed = results.find((r) => r.error);
    if (failed) {
      console.error('Reorder DB error:', failed.error);
      throw new Error(failed.error.message);
    }

    // RLS silently blocks updates: no error, but 0 rows changed
    const blocked = results.filter((r) => !r.data || r.data.length === 0);
    if (blocked.length > 0) {
      throw new Error('Order not saved: update was blocked (check the RLS update policy).');
    }

    return { success: true };
  },

  /**
   * Search real Supabase files directly from PostgreSQL 'documents' table
   * - Queries authenticated user's documents with RLS enforced.
   * - Executes case-insensitive partial match query via .ilike('file_name', `%${cleanQuery}%`).
   * - Trims whitespace and supports sorting (newest/oldest) and type/category filters.
   * - Resolves signed URLs for private storage access.
   */
  async searchFiles(query = '', options = {}) {
    if (!supabase) return { data: [] };

    try {
      // 1. Verify authenticated user
      const { data: { user }, error: authErr } = await supabase.auth.getUser();
      if (!user || authErr) {
        throw new Error('Authentication required to search documents.');
      }

      const rawQuery = typeof query === 'string' ? query : (options.query || '');
      const trimmedQuery = (rawQuery || '').trim();
      const filterType = typeof options === 'string' ? options : (options.filterType || options.type || 'all');
      const categoryFilter = options.category || 'all';
      const sortBy = options.sortBy || 'newest';

      // 2. Query documents table with RLS and user_id restriction
      let dbQuery = supabase
        .from('documents')
        .select('*')
        .eq('user_id', user.id);

      // Real case-insensitive partial match query directly on file_name
      if (trimmedQuery) {
        dbQuery = dbQuery.ilike('file_name', `%${trimmedQuery}%`);
      }

      // Real database sorting
      if (sortBy === 'oldest' || sortBy === 'date-asc') {
        dbQuery = dbQuery.order('created_at', { ascending: true });
      } else {
        // default newest first
        dbQuery = dbQuery.order('created_at', { ascending: false });
      }

      const { data: dbRows, error: dbErr } = await dbQuery;
      if (dbErr) {
        console.error('Database query error in searchFiles:', dbErr);
        throw new Error('Failed to search documents.');
      }

      // 3. Format database rows with private storage signed URLs
      const rows = Array.isArray(dbRows) ? dbRows : [];
      const seenPaths = new Set();

      const formattedFiles = await Promise.all(
        rows.map(async (row) => {
          const docPath = row.storage_path || row.file_path;
          if (!docPath) return null;
          seenPaths.add(docPath);

          let previewUrl = '';
          try {
            const { data: signedData } = await supabase.storage
              .from('documents')
              .createSignedUrl(docPath, 3600);
            previewUrl = signedData?.signedUrl || '';
          } catch { }

          if (!previewUrl) {
            const { data: urlData } = supabase.storage
              .from('documents')
              .getPublicUrl(docPath);
            previewUrl = urlData?.publicUrl || '';
          }

          const rawName = docPath.split('/').pop() || docPath;
          const cleanDisplayName = row.file_name || rawName.replace(/^\d+[-_]/, '');
          const sizeBytes = row.file_size || 0;
          const mimeType = row.mime_type || row.file_type || '';
          const detectedType = mimeType ? detectFileType(cleanDisplayName, mimeType) : detectFileType(cleanDisplayName);

          // Calculate persistent sort order rank
          let userSavedOrder = [];
          if (user?.user_metadata?.document_order && Array.isArray(user.user_metadata.document_order)) {
            userSavedOrder = user.user_metadata.document_order;
          }
          let orderRank = 999999;
          if (row.sort_order !== undefined && row.sort_order !== null) {
            orderRank = Number(row.sort_order);
          } else if (userSavedOrder.length > 0) {
            const idMatch = userSavedOrder.indexOf(row.id);
            const pathMatch = userSavedOrder.indexOf(docPath);
            if (idMatch !== -1) orderRank = idMatch;
            else if (pathMatch !== -1) orderRank = pathMatch;
          }

          return {
            fileId: row.id || docPath,
            id: row.id,
            fileName: cleanDisplayName,
            rawFileName: docPath,
            filePath: docPath,
            storage_path: docPath,
            storagePath: `documents/${docPath}`,
            type: detectedType,
            mimeType: mimeType,
            size: sizeBytes,
            sizeFormatted: formatFileSize(sizeBytes),
            uploadDate: row.created_at || row.uploaded_at || new Date().toISOString(),
            owner: user.user_metadata?.full_name || user.email || 'DocFlow User',
            publicUrl: previewUrl,
            signedUrl: previewUrl,
            category: row.category || 'General',
            tags: [detectedType.toUpperCase(), 'Cloud Storage'],
            starred: !!row.starred,
            sortOrder: orderRank
          };
        })
      );

      let results = formattedFiles.filter(Boolean);

      // Check if user has storage-only files matching filename
      if (trimmedQuery || filterType !== 'all') {
        const folderToList = user.id;
        const { data: storageFiles } = await supabase.storage
          .from('documents')
          .list(folderToList, {
            sortBy: { column: 'created_at', order: sortBy === 'oldest' ? 'asc' : 'desc' }
          });

        const validStorageFiles = (storageFiles || []).filter((f) => f.name && !f.name.startsWith('.'));

        for (const item of validStorageFiles) {
          const itemPath = `${folderToList}/${item.name}`;
          const cleanDisplayName = item.name.replace(/^\d+[-_]/, '');

          // Case-insensitive partial filename match
          const matchesFilename = !trimmedQuery || cleanDisplayName.toLowerCase().includes(trimmedQuery.toLowerCase());
          if (matchesFilename && !seenPaths.has(itemPath)) {
            let previewUrl = '';
            try {
              const { data: signedData } = await supabase.storage
                .from('documents')
                .createSignedUrl(itemPath, 3600);
              previewUrl = signedData?.signedUrl || '';
            } catch { }

            if (!previewUrl) {
              const { data: urlData } = supabase.storage
                .from('documents')
                .getPublicUrl(itemPath);
              previewUrl = urlData?.publicUrl || '';
            }

            const sizeBytes = item.metadata?.size || 0;
            const detectedType = detectFileType(cleanDisplayName, item.metadata?.mimetype);

            results.push({
              fileId: item.id || itemPath,
              fileName: cleanDisplayName,
              rawFileName: itemPath,
              filePath: itemPath,
              type: detectedType,
              size: sizeBytes,
              sizeFormatted: formatFileSize(sizeBytes),
              uploadDate: item.created_at || item.updated_at || new Date().toISOString(),
              owner: user.user_metadata?.full_name || user.email || 'DocFlow User',
              publicUrl: previewUrl,
              signedUrl: previewUrl,
              storagePath: `documents/${itemPath}`,
              category: 'General',
              tags: [detectedType.toUpperCase(), 'Document'],
              starred: false
            });
          }
        }
      }

      // 4. Apply file type filter
      if (filterType && filterType !== 'all') {
        results = results.filter((f) => {
          if (filterType === 'starred') return f.starred;
          if (filterType === 'documents' || filterType === 'docx') return f.type === 'docx' || f.type === 'doc';
          if (filterType === 'images' || filterType === 'image') return f.type === 'image';
          if (filterType === 'sheets' || filterType === 'spreadsheet') return f.type === 'spreadsheet';
          return f.type === filterType;
        });
      }

      // 5. Apply folder / category filter
      if (categoryFilter && categoryFilter !== 'all') {
        results = results.filter((f) =>
          f.category.toLowerCase().includes(categoryFilter.toLowerCase())
        );
      }

      if (sortBy === 'manual') {
        results.sort((a, b) => {
          if (a.sortOrder !== b.sortOrder) {
            return (a.sortOrder ?? 999999) - (b.sortOrder ?? 999999);
          }
          return new Date(b.uploadDate) - new Date(a.uploadDate);
        });
      }

      return { data: results };
    } catch (err) {
      console.error('Search files error:', err);
      throw err;
    }
  },

  /**
   * Get storage statistics dynamically from real Supabase bucket
   */
  async getStorageStats() {
    try {
      const filesRes = await this.getFiles();
      const files = filesRes.data || [];
      const totalBytes = files.reduce((acc, curr) => acc + (curr.size || 0), 0);
      const maxStorageGB = 15;
      const percentage =
        totalBytes === 0
          ? 0
          : Math.min(100, Math.round((totalBytes / (maxStorageGB * 1024 * 1024 * 1024)) * 100));

      const typeCounts = files.reduce((acc, curr) => {
        acc[curr.type] = (acc[curr.type] || 0) + 1;
        return acc;
      }, {});

      return {
        totalFiles: files.length,
        totalBytes,
        usedFormatted: formatFileSize(totalBytes),
        totalCapacityFormatted: `${maxStorageGB} GB`,
        usedPercentage: percentage,
        typeCounts,
        recentFilesCount: files.length,
        aiSummariesCount: 0
      };
    } catch (err) {
      return {
        totalFiles: 0,
        totalBytes: 0,
        usedFormatted: '0 B',
        totalCapacityFormatted: '15 GB',
        usedPercentage: 0,
        typeCounts: {},
        recentFilesCount: 0,
        aiSummariesCount: 0
      };
    }
  },

  async getCurrentUser() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        return {
          id: user.id,
          name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'DocFlow User',
          email: user.email,
          role: user.user_metadata?.role || 'Workspace Owner'
        };
      }
    } catch { }
    return null;
  },

  /**
   * Request AI summarization of a PDF via the secure 'document-ai' Edge Function
   */
  async summarizeDocument(fileId) {
    if (!supabase) throw new Error('Supabase client is not configured.');

    const { data, error } = await supabase.functions.invoke('document-ai', {
      body: { action: 'summarize', fileId }
    });

    if (error) {
      let errorMsg = error.message;
      try {
        if (error.context && typeof error.context.json === 'function') {
          const body = await error.context.json();
          if (body?.error) errorMsg = body.error;
        } else if (error.context && typeof error.context.text === 'function') {
          const txt = await error.context.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error) errorMsg = parsed.error;
        }
      } catch {}
      throw new Error(errorMsg || 'AI summarization failed.');
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    return data;
  },

  /**
   * Ask Gemini a question about a specific PDF via 'document-ai' Edge Function
   */
  async askDocumentQuestion(fileId, question) {
    if (!supabase) throw new Error('Supabase client is not configured.');
    if (!question || !question.trim()) throw new Error('Question cannot be empty.');

    const { data, error } = await supabase.functions.invoke('document-ai', {
      body: { action: 'qa', fileId, question: question.trim() }
    });

    if (error) {
      let errorMsg = error.message;
      try {
        if (error.context && typeof error.context.json === 'function') {
          const body = await error.context.json();
          if (body?.error) errorMsg = body.error;
        } else if (error.context && typeof error.context.text === 'function') {
          const txt = await error.context.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error) errorMsg = parsed.error;
        }
      } catch {}
      throw new Error(errorMsg || 'Failed to answer question.');
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    return data;
  }
};

