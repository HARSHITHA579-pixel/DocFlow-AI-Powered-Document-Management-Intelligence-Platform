
# DocFlow AI — Intelligent Document Management & RAG Platform

**An AI-powered document intelligence platform that transforms static documents into searchable, contextual, and interactive knowledge sources using Retrieval-Augmented Generation (RAG).**

DocFlow AI brings document management and AI-powered information retrieval into a unified platform. Users can upload, organize, search, and interact with their documents while leveraging AI to retrieve relevant information and generate context-aware responses.

The goal is simple: **Make Documents Intelligent.**

---
## How DocFlow AI Works — System Architecture

The architecture combines document ingestion, cloud storage, retrieval, and AI-powered response generation.


### System Architecture

```mermaid
flowchart TD
    %% Application Layer
    A["User<br/>Upload PDF and Image Documents"]
    B["Web Application<br/>React + Vite"]
    C["Authentication<br/>Supabase Auth"]
    D["Cloud Storage<br/>Supabase Storage"]

    A --> B
    B --> C
    C --> D

    %% Backend and Data Layer
    D --> E["Document Management<br/>Upload, Delete and Reorder"]
    E --> F["Database<br/>Supabase PostgreSQL"]
    F --> G["Document Metadata<br/>Sort Order and Document Records"]

    %% AI Intelligence Layer
    G --> H["AI Integration<br/>Supabase Edge Functions"]
    H --> I["Gemini AI<br/>Google Gemini API"]

    %% User-facing Capabilities
    I --> J["AI-Powered Search<br/>Retrieve Relevant Information"]
    I --> K["Document Understanding<br/>Context-Aware Responses"]
    I --> L["Document Intelligence<br/>AI-Assisted Information Retrieval"]

    %% Styling
    classDef application fill:#e8f2ff,stroke:#3978bd,color:#172b50,stroke-width:1.5px
    classDef authentication fill:#eee9ff,stroke:#8065c5,color:#30245c,stroke-width:1.5px
    classDef storage fill:#e2f5e9,stroke:#35966b,color:#174c35,stroke-width:1.5px
    classDef database fill:#fce3e9,stroke:#ce6681,color:#632a3a,stroke-width:1.5px
    classDef ai fill:#fff1d6,stroke:#d59b36,color:#68440b,stroke-width:1.5px
    classDef features fill:#e4f4f0,stroke:#399b85,color:#174d40,stroke-width:1.5px

    class A,B application
    class C authentication
    class D,E storage
    class F,G database
    class H,I ai
    class J,K,L features
```
---

## The Problem

Organizations and individuals work with large amounts of documents, including PDFs, reports, and other files.

However, accessing useful information from these documents often involves:

- Manually searching through lengthy documents.
- Switching between multiple files to find relevant information.
- Difficulty organizing and managing growing document collections.
- Losing context when retrieving information from different documents.
- Spending time extracting information that could be retrieved automatically.

Traditional document storage systems help organize files, but they do not necessarily understand the information contained within them.

The challenge is to move beyond storing documents and make their information accessible, searchable, and meaningful.

## The Solution — DocFlow AI

DocFlow AI addresses this challenge by combining document management capabilities with Retrieval-Augmented Generation (RAG).

Instead of treating documents as static files, DocFlow AI makes them searchable knowledge sources that users can interact with through AI.

The platform integrates:

- Document upload and storage.
- Secure user authentication.
- Document organization and management.
- AI-powered information retrieval.
- Context-aware response generation.
- Gemini integration for AI capabilities.

### Example: Interacting with Documents

**Step 1 — Upload**

A user uploads multiple PDF documents to DocFlow AI.

**Step 2 — Organize**

The documents are stored and organized within the user's workspace.

**Step 3 — Retrieve**

The user searches for specific information or asks a question related to the uploaded documents.

**Step 4 — Understand**

The RAG pipeline retrieves relevant information and uses it as context for AI-powered response generation.

**Result:** Instead of manually going through multiple documents, users can interact with their document collection and retrieve relevant information more efficiently.

---

### Architecture Components

| Component | Purpose |
|---|---|
| **Supabase Authentication** | Handles user authentication and session persistence. |
| **Document Workspace** | Provides the interface for uploading, organizing, and managing documents. |
| **Supabase Storage** | Stores uploaded PDF and image files. |
| **Document Processing** | Prepares document content for retrieval. |
| **Knowledge Indexing** | Organizes document information for retrieval. |
| **Retrieval Pipeline** | Finds relevant information based on user queries. |
| **Gemini AI** | Generates AI-powered responses using retrieved context. |
| **Supabase Edge Function** | Provides the backend integration for Gemini API requests. |
| **User Interface** | Displays documents and AI-generated responses. |

---

## Core Features

### 1. Document Management

- Upload PDF and image files.
- Store documents using Supabase Storage.
- Search and delete uploaded documents.
- Organize documents through drag-and-drop reordering.
- Maintain document ordering using database-backed sorting.

### 2. Authentication & Security

- Supabase Authentication.
- Persistent user sessions.
- Supabase backed document storage.
- Backend AI integration through Edge Functions.

### 3. AI-Powered Document Intelligence

- Retrieval Augmented Generation architecture.
- Context aware information retrieval.
- Gemini API integration.
- AI powered responses using retrieved document information.

### 4. Interactive User Interface

- Responsive React based interface.
- Drag and drop document organization using `@dnd-kit/core`.
- Smooth animations using Framer Motion.
- Client side navigation using React Router.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite |
| Styling | Tailwind CSS |
| UI & Animation | Framer Motion |
| Navigation | React Router |
| HTTP Requests | Axios |
| Drag & Drop | @dnd-kit/core |
| Backend & Database | Supabase |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Serverless Backend | Supabase Edge Functions |
| AI Integration | Google Gemini API |
| Architecture | Retrieval-Augmented Generation (RAG) |

---

## Setup & Installation

Follow the steps below to run DocFlow AI locally.

### Prerequisites

- Node.js
- npm
- Git
- Supabase project credentials
- Google Gemini API configuration

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
cd DocFlow-AI
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create your environment file:

```bash
cp .env.example .env
```

Configure the required Supabase project URL and publishable key according to the project's environment configuration.

Configure the Gemini API credentials securely through the Supabase Edge Function environment. Do not expose API keys in frontend code.

### 4. Configure Supabase

- Set up your Supabase project.
- Configure Authentication.
- Configure Storage.
- Apply the provided SQL migrations.
- Configure the required Edge Functions.

### 5. Run the Application

```bash
npm run dev
```

Open the local URL displayed in your terminal to access DocFlow AI.

---

<p align="center">
  <strong>DocFlow AI — Make Documents Intelligent.</strong>
</p>
