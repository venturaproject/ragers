//! The RAG pipeline: `pdf::text` → [`chunker`] → [`embeddings`] →
//! [`vector_store`] on ingest; [`embeddings`] → [`vector_store`] →
//! [`answer`] on query.

pub mod answer;
pub mod chunker;
pub mod embeddings;
pub mod erp_sync;
pub mod pii;
pub mod service;
pub mod vector_store;

use crate::config::Config;

use answer::{AnswerClient, Answerer};
use embeddings::EmbeddingsClient;
use vector_store::VectorStore;

/// Dimensionality of `EMBEDDINGS_MODEL`'s output vectors. NIM's
/// `nemotron-3.5-embed-1b` (the default) emits 2048-dim vectors. Model changes
/// require re-embedding every stored chunk into a separate collection before
/// switching `QDRANT_COLLECTION`; vectors from different models must not be
/// mixed even when their dimensions match. NIM's embedding catalog turns over
/// fast — `GET /v1/models` against `LLM_BASE_URL` lists models live for the
/// configured account.
pub const EMBEDDING_DIM: u64 = 2048;

/// Embeddings + at least one configured chat provider + Qdrant, bundled behind
/// one gate: `/api/rag/*` needs all of them, so [`AppState::rag`](crate::state::AppState::rag)
/// is `None` unless NVIDIA embeddings are configured and Qdrant was reachable
/// at startup — the routes then answer 503 instead of half-working.
pub struct RagEngine {
    pub embeddings: EmbeddingsClient,
    pub answerer: Answerer,
    pub vector_store: VectorStore,
    pub chunk_size: usize,
    pub chunk_overlap: usize,
    pub top_k: u64,
}

impl RagEngine {
    /// `None` when `LLM_API_KEY` is unset. `Err` when the key is set but
    /// Qdrant couldn't be reached/prepared — a startup-time failure, not a
    /// per-request one, since Qdrant is core to the service rather than an
    /// optional integration the way OCR was in the sibling project.
    pub async fn from_config(config: &Config) -> anyhow::Result<Option<Self>> {
        let Some(api_key) = config.llm_api_key.clone().filter(|k| !k.is_empty()) else {
            return Ok(None);
        };

        let embeddings = EmbeddingsClient::new(
            &config.llm_base_url,
            &api_key,
            &config.embeddings_model,
            config.llm_timeout_secs,
        )?;
        let nvidia_answerer = AnswerClient::new(
            &config.llm_base_url,
            &api_key,
            &config.chat_model,
            config.llm_max_tokens,
            config.llm_timeout_secs,
        )?;
        let groq_answerer = config
            .groq_token
            .as_deref()
            .map(|token| {
                AnswerClient::groq(
                    &config.groq_base_url,
                    token,
                    &config.groq_chat_model,
                    config.groq_max_completion_tokens,
                    config.llm_timeout_secs,
                )
            })
            .transpose()?;
        let answerer = Answerer::new(nvidia_answerer, groq_answerer);
        let vector_store =
            VectorStore::connect(&config.qdrant_url, &config.qdrant_collection, EMBEDDING_DIM)
                .await?;

        Ok(Some(Self {
            embeddings,
            answerer,
            vector_store,
            chunk_size: config.chunk_size_chars,
            chunk_overlap: config.chunk_overlap_chars,
            top_k: config.rag_top_k,
        }))
    }
}
